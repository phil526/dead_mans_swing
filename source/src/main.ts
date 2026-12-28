// DEAD MAN'S SWING: scenes, drawing and HUD. Game rules live in game.ts.
import { VW, VH, HEROES } from './defs';
import { ART, loadAll, AtlasX } from './assets';
import { Game, Hero, Foe, FOE, RIDE_K, isBoss } from './game';
import { BOSS2_KINDS, BOSS_INFO } from './boss2';
import { WEAPONS, BOUNTIES, DIFFS } from './extras';
import { drawFrame, drawFrameX, silhouette, drawProp, PROP, propH } from './sprites';
import { cpuPad } from './ai';
import { pollInput, initTouch, touch, testInput, Device, blankPad, Act, Kind, bindLabel, setBind, resetBinds, capture, captureReset, takeNav, padCount, BIND, bindName , touchPref, chooseDpad } from './input';
import { skinButtons } from './buttons';
import { GROUND, BOSS_X, WAVES, STAGE, STAGES } from './level';
import * as sfx from './audio';
import { drawBgTrain, drawStreetLife, drawFolk, drawTrain } from './lifedraw';
import { drawSceneryBack, drawSceneryFront, drawSceneryLight } from './scenery';
import { bossLook, drawBossBack, drawBossFront, drawBossBullet, drawChaseGround, drawChaseTrain, drawDim, drawBossOverlay, drawWreck, drawLoose } from './bossdraw';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const g = canvas.getContext('2d')!;
let K = 1;
// Edge on the Xbox: ask for the raw controller (not the cursor), keep inside the TV's safe area, draw at 960x540 and scale up
const XBOX = /xbox/i.test(navigator.userAgent);
let lowRes = XBOX; // also switched on anywhere the game can't hold its frame rate
function resize() {
  const s = Math.min(innerWidth / VW, innerHeight / VH) * (XBOX ? 0.94 : 1);
  const cw = Math.floor(VW * s), ch = Math.floor(VH * s);
  canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
  K = lowRes ? 1 : Math.min(2, Math.max(1, (cw * (devicePixelRatio || 1)) / VW));
  canvas.width = Math.round(VW * K); canvas.height = Math.round(VH * K);
}
addEventListener('resize', resize); resize();
if (XBOX) {
  // B can act as the browser's Back on the console, and B is also the roll button: swallow the Back so the page stays put
  try { history.pushState({ dms: 1 }, ''); } catch { /* sandboxed */ }
  addEventListener('popstate', () => { try { history.pushState({ dms: 1 }, ''); } catch { /* sandboxed */ } });
  // full screen on the first press that the browser counts as a gesture
  const fs = () => { const el = document.documentElement as any; if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => { /* not allowed yet */ }); };
  ['pointerdown', 'keydown'].forEach((ev) => addEventListener(ev, fs, { passive: true }));
}
let slowT = 0;
skinButtons();
const touchRoot = document.getElementById('touch')!;
initTouch(touchRoot);

const FONT = '"Press Start 2P", monospace';
type Scene = 'loading' | 'title' | 'select' | 'game' | 'help' | 'clear' | 'controls' | 'bonus' | 'ending';
let scene: Scene = 'loading'; let loadF = 0; let t = 0;
let game: Game | null = null; let paused = false; let pauseSel = 0;
// Played from the Trocadero Arcade website (phil526.github.io): the title and pause menus then offer
// BACK TO ARCADE, which opens the arcade's home page. Hidden on the Claude link and elsewhere (?arcade shows it anywhere).
const ARCADE = /^(phil526\.github\.io|(www\.)?trocaderoarcade\.com)$/.test(location.hostname) || new URLSearchParams(location.search).has('arcade');
const goToArcade = () => { setTimeout(() => { location.href = (/trocaderoarcade\.com$/.test(location.hostname) ? location.origin + '/' : 'https://www.trocaderoarcade.com/'); }, 200); };
const MENU = ['1 PLAYER', '1 PLAYER + CPU PARTNER', '2 PLAYERS', 'TEST STAGE (GOD MODE)', 'HOW TO PLAY', 'CONTROLS', 'START AT', 'TOUCH', ...(ARCADE ? ['BACK TO ARCADE'] : [])];
const TOUCH_LBL = () => 'TOUCH CONTROLS: ' + (touchPref.dpad ? 'D-PAD' : 'JOYSTICK');
function toggleDpad() { chooseDpad(!touchPref.dpad); sfx.chime('menuMove'); }
// stages unlock as you reach them (the test stage can start anywhere)
let reached = 1; try { reached = Math.max(1, Number(localStorage.getItem('dms_reached_v1')) || 1); } catch { /* storage blocked */ }
function reach(n: number) { if (n > reached) { reached = n; try { localStorage.setItem('dms_reached_v1', String(n)); } catch { /* storage blocked */ } } }
let menuSel = 0; const MY0 = ARCADE ? 404 : 410, MDY = ARCADE ? 15 : 16; let stageSel = 1; let endT = 0; let endScores: [string, number][] = []; let cpuMode = false;
let testStage = false; let need = 1;
type SelP = { dev: string; cur: number; ok: boolean };
let sel: SelP[] = []; let selGo = -1;
let tap: { x: number; y: number } | null = null;
let contT = 0; let overT = 0; let clearT = 0; let bossMusic = false;
const IDS: ('deuce' | 'mars')[] = ['deuce', 'mars'];
const SPAWN_KINDS = ['rifle', 'bomb', 'knife', 'brute', 'rider'];
let spawnK = 0;
let diffSel = 1; let contLeft = 5; let gradeStamp = false;

canvas.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect();
  tap = { x: ((e.clientX - r.left) / r.width) * VW, y: ((e.clientY - r.top) / r.height) * VH };
});

// ---------------------------------------------------------------- drawing helpers
function text(s: string, x: number, y: number, size = 16, col = '#fff', align: CanvasTextAlign = 'center', outline = '#1a0d14') {
  g.font = `${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'alphabetic';
  if (outline) { g.lineWidth = Math.max(3, size / 3); g.strokeStyle = outline; g.lineJoin = 'round'; g.strokeText(s, x, y); }
  g.fillStyle = col; g.fillText(s, x, y);
}
function face(id: string, x: number, y: number, s: number, dim = false) {
  const im = ART.img.faces; const i = id === 'deuce' ? 0 : 1;
  g.fillStyle = '#1a0d14'; g.fillRect(x - 3, y - 3, s + 6, s + 6);
  g.globalAlpha = dim ? 0.35 : 1;
  if (im) g.drawImage(im, i * 140, 0, 140, 140, x, y, s, s);
  g.globalAlpha = 1;
  g.strokeStyle = '#e8b04a'; g.lineWidth = 2; g.strokeRect(x - 1, y - 1, s + 2, s + 2);
}
function heart(x: number, y: number, s: number, full: boolean) {
  g.beginPath(); g.moveTo(x, y + s * 0.3);
  g.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3); g.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
  g.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3); g.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3);
  g.fillStyle = full ? '#e8383a' : '#3a1820'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#1a0d14'; g.stroke();
  if (full) { g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(x - s * 0.3, y + s * 0.18, s * 0.14, s * 0.14); }
}
function diamond(x: number, y: number, s: number, f: number) {
  g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.7, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.7, y); g.closePath();
  g.fillStyle = '#2a1a30'; g.fill();
  if (f > 0) { g.save(); g.clip(); g.fillStyle = f >= 1 ? '#7ad6ff' : '#3a7aa0'; g.fillRect(x - s, y + s - 2 * s * Math.min(1, f), 2 * s, 2 * s); g.restore(); }
  g.lineWidth = 2; g.strokeStyle = '#1a0d14'; g.stroke();
}
function star(x: number, y: number, r: number, rot: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = rot + (i * Math.PI) / 5 - Math.PI / 2; const rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath();
}
const money = (n: number) => '$' + Math.floor(n).toLocaleString('en-US');

// ---------------------------------------------------------------- the world
function drawSky(cam: number) {
  const im = ART.img[STAGE.sky] || ART.img.sky;
  if (!im) { const gr = g.createLinearGradient(0, 0, 0, GROUND); gr.addColorStop(0, '#3a1a4a'); gr.addColorStop(0.6, '#ff7a2a'); gr.addColorStop(1, '#ffc46a'); g.fillStyle = gr; g.fillRect(0, 0, VW, GROUND); return; }
  const s = 0.68, w = im.width * s, h = im.height * s; const y = -58;
  let x0 = -((cam * 0.1) % (w * 2));
  for (let k = 0; x0 + k * w < VW; k++) {
    const x = x0 + k * w; if (x + w < 0) continue;
    if (k % 2) { g.save(); g.translate(x + w, y); g.scale(-1, 1); g.drawImage(im, 0, 0, w, h); g.restore(); } else g.drawImage(im, x, y, w, h);
  }
  // the night sky's moon is drawn on its own so the mirrored sky tiles don't show two of them
  const moon = STAGE.n === 3 ? ART.img.moon3 : null;
  if (moon) { const ms = s * 0.9; g.drawImage(moon, 720 - cam * 0.03, 10, moon.width * ms, moon.height * ms); }
}
function drawFarTown(cam: number) {
  const town = ART.atlas[STAGE.atlas] || ART.atlas.town; if (!town) return;
  const sil = silhouette(town, STAGE.far);
  const nf = town.frames.length;
  g.globalAlpha = 0.55;
  const par = 0.4, span = 1300; const off = cam * par;
  const order = [3, 1, 5, 0, 7, 2, 4];
  for (let k = Math.floor(off / span) - 1; k <= Math.floor((off + VW) / span) + 1; k++) {
    let x = k * span - off;
    for (let i = 0; i < 4; i++) { const fr = order[(k * 3 + i + 70) % order.length] % nf; drawFrame(g, sil, fr, x + 90, GROUND - 46, false, 0.48); x += 300; }
  }
  g.globalAlpha = 1;
  // telegraph poles
  g.strokeStyle = 'rgba(60,24,40,0.7)'; g.lineWidth = 3;
  const pOff = cam * 0.6;
  for (let k = Math.floor(pOff / 380) - 1; k <= Math.floor((pOff + VW) / 380) + 1; k++) {
    const x = k * 380 - pOff + 40; g.beginPath(); g.moveTo(x, GROUND - 30); g.lineTo(x, GROUND - 190); g.moveTo(x - 18, GROUND - 178); g.lineTo(x + 18, GROUND - 178); g.stroke();
  }
  g.beginPath(); g.lineWidth = 1.2;
  for (let k = Math.floor(pOff / 380) - 1; k <= Math.floor((pOff + VW) / 380) + 1; k++) {
    const x = k * 380 - pOff + 40; g.moveTo(x - 16, GROUND - 176); g.quadraticCurveTo(x + 174, GROUND - 158, x + 364, GROUND - 176);
  }
  g.stroke();
}
function drawStreet(gm: Game, cam: number) {
  const gr = g.createLinearGradient(0, GROUND - 10, 0, VH); const C = STAGE.ground; gr.addColorStop(0, C[0]); gr.addColorStop(0.35, C[1]); gr.addColorStop(1, C[2]);
  g.fillStyle = gr; g.fillRect(0, GROUND - 6, VW, VH - GROUND + 6);
  // wheel ruts and stones
  g.strokeStyle = 'rgba(80,40,20,0.35)'; g.lineWidth = 2;
  for (const yy of [GROUND + 22, GROUND + 30, GROUND + 50]) { g.beginPath(); g.moveTo(0, yy); g.lineTo(VW, yy); g.stroke(); }
  g.fillStyle = 'rgba(70,35,20,0.45)';
  for (let k = Math.floor(cam / 70); k < (cam + VW) / 70 + 1; k++) { const h = (k * 7919) % 97; g.fillRect(k * 70 - cam + (h % 40), GROUND + 10 + (h % 56), 4 + (h % 5), 2); }
  // boardwalk in front of each building
  for (const b of gm.blds) {
    const x = b.x - cam; if (x > VW || x + b.w < 0) continue;
    g.fillStyle = '#6a3a22'; g.fillRect(x - 6, GROUND - 8, b.w + 12, 10);
    g.fillStyle = '#8a5230'; for (let px = 0; px < b.w + 12; px += 18) g.fillRect(x - 6 + px, GROUND - 8, 16, 3);
  }
}
function drawBuildings(gm: Game, cam: number) {
  const town = ART.atlas[STAGE.atlas];
  for (const b of gm.blds) {
    const x = b.x - cam; if (x > VW + 20 || x + b.w < -20 || b.hidden) continue;
    const at = b.at ? ART.atlas[b.at] : town;
    if (at) drawFrame(g, at, b.frame, x + b.w / 2, GROUND, false, b.s);
    else { g.fillStyle = '#7a4a2a'; g.fillRect(x, b.y, b.w, b.h); }
  }
  // ladders the art doesn't already show
  for (const L of gm.ladders) {
    if (L.drawn) continue; const x = L.x - cam; if (x < -30 || x > VW + 30) continue;
    g.fillStyle = '#4a2814'; g.fillRect(x - 13, L.y0 - 6, 4, L.y1 - L.y0 + 6); g.fillRect(x + 9, L.y0 - 6, 4, L.y1 - L.y0 + 6);
    g.fillStyle = '#9a6034'; g.fillRect(x - 12, L.y0 - 6, 2, L.y1 - L.y0 + 6); g.fillRect(x + 10, L.y0 - 6, 2, L.y1 - L.y0 + 6);
    for (let y = L.y0 + 4; y < L.y1; y += 20) { g.fillStyle = '#7a4424'; g.fillRect(x - 11, y, 22, 4); }
  }
  // lasso hooks: street poles, plus iron rings on buildings
  const mars = gm.heroes.find((h) => h.id === 'mars' && h.alive && !h.out);
  for (const k of gm.hooks) {
    const x = k.x - cam; if (x < -40 || x > VW + 40) continue;
    const onBld = gm.blds.some((b) => k.x >= b.x && k.x <= b.x + b.w && k.y > b.y - 20);
    if (!onBld) {
      g.fillStyle = '#3a2016'; g.fillRect(x - 4, k.y + 8, 8, GROUND - k.y - 8);
      g.fillStyle = '#6a4026'; g.fillRect(x - 2, k.y + 8, 3, GROUND - k.y - 8);
      g.fillStyle = '#3a2016'; g.fillRect(x - 22, k.y + 6, 44, 6);
    }
    g.strokeStyle = '#2a1a14'; g.lineWidth = 5; g.beginPath(); g.arc(x, k.y + 2, 8, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#c9a060'; g.lineWidth = 2; g.beginPath(); g.arc(x, k.y + 2, 8, 0, Math.PI * 2); g.stroke();
    if (mars) {
      const dx = k.x - mars.x, dy = mars.y - 100 - k.y;
      if (dy > -20 && dy < 330 && Math.abs(dx) < 240) { const p = 0.5 + 0.5 * Math.sin(t * 8); g.strokeStyle = `rgba(255,214,90,${0.35 + p * 0.5})`; g.lineWidth = 2; g.beginPath(); g.arc(x, k.y + 2, 13 + p * 4, 0, Math.PI * 2); g.stroke(); }
    }
  }
}
// barrels and crates sit in front of the actors, so ducking behind one reads as hiding
function drawCovers(gm: Game, cam: number) {
  for (const c of gm.covers) {
    const pr = c.at ? ART.atlas[c.at] : ART.atlas.rider;
    if (c.hp <= 0) continue; const x = c.x - cam; if (x < -80 || x > VW + 80) continue;
    const jig = c.hitT > 0 ? Math.sin(c.hitT * 120) * 2 : 0;
    if (pr) {
      drawFrame(g, pr, c.frame, x + jig, GROUND + 3, false, c.s);
      const dmg = 1 - c.hp / c.max;
      if (dmg > 0) { g.globalAlpha = dmg * 0.45; drawFrame(g, silhouette(pr, '#2a1208'), c.frame, x + jig, GROUND + 3, false, c.s); g.globalAlpha = 1; }
      if (c.hitT > 0) { g.globalAlpha = c.hitT * 3; drawFrame(g, silhouette(pr, '#ffe0a0'), c.frame, x + jig, GROUND + 3, false, c.s); g.globalAlpha = 1; }
      // cracks
      g.strokeStyle = 'rgba(30,12,6,0.85)'; g.lineWidth = 2; const top = GROUND - c.h;
      for (let k = 0; k < c.max - c.hp; k++) { const cx = x + jig + ((k * 37) % 30) - 15, cy = top + 12 + ((k * 23) % (c.h - 24)); g.beginPath(); g.moveTo(cx - 8, cy - 6); g.lineTo(cx, cy); g.lineTo(cx - 3, cy + 9); g.moveTo(cx, cy); g.lineTo(cx + 9, cy + 2); g.stroke(); }
    } else { g.fillStyle = '#7a4a2a'; g.fillRect(x - c.w / 2, GROUND - c.h, c.w, c.h); }
  }
}

// ---------------------------------------------------------------- actors
const NEW_KINDS = new Set(['shield', 'lasso', 'gatling', 'sniper']);
// a shield man whose door has been shot away fights on as a plain gunman
const bareShield = (f: Foe) => f.kind === 'shield' && (f as any).door <= 0 && !((f as any).broke > 0) && f.state !== 'dying' && f.state !== 'dead';
function foeAtlas(f: Foe): AtlasX | undefined {
  if (f.kind === 'boss') return ART.atlas.boss; if (f.kind === 'rider') return ART.atlas.rider;
  if (BOSS2_KINDS.has(f.kind)) return f.kind === 'ruby' || f.kind === 'garnet' ? ART.atlas.sisters : ART.atlas[f.kind];
  if (NEW_KINDS.has(f.kind) && !bareShield(f)) return ART.atlas.outlaws2 || ART.atlas.foes;
  return ART.atlas.foes;
}
function foeFrame(f: Foe): number {
  const D = f.d; const A = f as any;
  if (BOSS2_KINDS.has(f.kind) && game?.b2) return game.b2.frame(f);
  if (f.kind === 'boss') {
    if (f.state === 'dead') return 10;
    if (f.state === 'dying') return f.st < 0.5 ? 8 : f.st < 1.2 ? 9 : 10;
    if (f.state === 'intro') return 0;
    if (f.flash > 0.06 || f.stun > 0) return f.stun > 0.2 ? 9 : 8;
    if (!f.onGround) return f.vy < 0 ? 6 : 6;
    if (A.post > 0) return A.pose ?? 3;
    if (A.move !== undefined && A.move < 0.35) return 5;
    return Math.floor(f.anim * 1.5) % 4 === 0 ? 0 : 0;
  }
  if (f.kind === 'rider') {
    if (f.state === 'dying') return f.st < 0.3 ? 4 : 5;
    if (f.state === 'dead') return 5;
    if (f.cd < 0.18 || f.cd > 0.6) return f.cd < 0.18 ? 3 : Math.floor(f.anim * 9) % 3;
    return Math.floor(f.anim * 9) % 3;
  }
  if (bareShield(f)) {
    const R = FOE.rifle; if (A.peek > 0) return R.aim; if (f.stun > 0 || f.flash > 0.07) return R.hit;
    return Math.abs(f.vx) > 5 ? R.walk[Math.floor(f.anim * 6) % 2] : R.walk[0];
  }
  if (f.kind === 'shield') {
    if (f.state === 'dying' || f.state === 'dead') return 3;
    if (A.broke > 0) return 3; if (A.peek > 0) return 2;
    return Math.abs(f.vx) > 5 ? [0, 1][Math.floor(f.anim * 5) % 2] : 0;
  }
  if (f.kind === 'lasso') {
    if (f.state === 'dying' || f.state === 'dead' || f.state === 'yanked') return 7;
    if (A.wind > 0 || A.post > 0) return 6;
    return Math.abs(f.vx) > 5 ? [4, 5][Math.floor(f.anim * 7) % 2] : 4;
  }
  if (f.kind === 'gatling') { if (f.state === 'dying' || f.state === 'dead') return 10; return A.flashF > 0 ? 9 : 8; }
  if (f.kind === 'sniper') return 11;
  if (f.state === 'dying') return f.st < 0.12 ? D.hit : D.dead;
  if (f.state === 'dead') return D.dead;
  if (f.state === 'yanked' || f.stun > 0 || f.flash > 0.07) return D.hit;
  if (f.kind === 'rifle' && (A.aiming > 0 || A.post > 0)) return f.kneel ? D.alt : D.aim;
  if (f.kind === 'bomb') { if (A.aiming > 0) return D.aim; if (A.post > 0) return D.alt; }
  if (f.kind === 'knife') { if (A.leap) return D.alt; if (A.post > 0) return D.aim; }
  if (f.kind === 'brute') { if (A.aiming > 0) return D.aim; if (A.post > 0) return D.alt; }
  if (Math.abs(f.vx) > 5) return D.walk[Math.floor(f.anim * (f.kind === 'knife' ? 9 : 6)) % D.walk.length];
  if (f.kind === 'rifle' && f.fixed) return D.aim;
  return D.walk[0];
}
function drawFoe(f: Foe, cam: number) {
  if (f.kind === 'barkeep') return; // drawn behind his counter by the saloon
  const at = foeAtlas(f); const x = f.x - cam; if (x < -200 || x > VW + 200) return;
  let fr = foeFrame(f); const A = f as any;
  // aim-down poses for outlaws shooting from roofs and balconies
  let atD: AtlasX | undefined = at, sc = f.scale; let flip = f.face > 0;
  if (f.kind === 'boss' && at) { const L = bossLook(game ? game.bf : null, f); atD = L.at || at; fr = L.fr; flip = L.flip; if (L.sc) sc = L.sc; }
  // the stage 2 and 3 bosses are painted facing right
  if (BOSS2_KINDS.has(f.kind)) { flip = f.face < 0; sc = 1; }
  // getting onto the train: riding up, standing on the saddle, the leap, hauling up over the roof edge (these frames face right)
  const bo = ART.atlas.boarders; let yOff = 0;
  if (bo && !f.dead) {
    const st = f.state;
    if (st === 'mount' || st === 'mstand' || st === 'leap' || st === 'climbup' || st === 'winout') {
      atD = bo; sc = st === 'winout' ? f.scale : 1; flip = f.face < 0;
      fr = st === 'mount' ? Math.floor(t * 8) % 2 : st === 'mstand' ? 2 : st === 'leap' ? 3 : f.kind === 'knife' ? 7 : 6;
      if (st === 'climbup') yOff = A.cy || 0;
    }
  }
  const dn = A.down ?? -1;
  if (dn >= 0 && ART.atlas.foesdown && !f.dead && f.state === 'act' && f.stun <= 0 && f.flash <= 0.07) {
    let d = -1;
    if (f.kind === 'rifle') d = A.post > 0 && !f.kneel ? 3 : (A.aiming > 0 || A.post > 0 || f.fixed || Math.abs(f.vx) < 5) ? dn : -1;
    else if (f.kind === 'brute') d = A.aiming > 0 ? 4 : A.post > 0 ? 5 : -1;
    else if (f.kind === 'knife') d = A.post > 0 ? 6 : -1;
    else if (f.kind === 'bomb') d = A.aiming > 0 || A.post > 0 ? 7 : -1;
    if (d >= 0) { fr = d; atD = ART.atlas.foesdown; sc = (d === 4 || d === 5 ? 1.18 : 1) * f.scale; }
  }
  if (f.kind === 'gatling' && f.dead && at) { drawFrame(g, at, 10, x, f.y, f.face > 0, f.scale, Math.max(0, 1 - Math.max(0, f.st - 3) / 1.5)); return; }
  if (f.state === 'dead' && !isBoss(f) && f.st > 0.45) {
    // arcade death: the body flashes white, then it's gone
    // body stays visible and fades; a light white wash flickers over it quickly
    if (!at) return;
    const fade = Math.max(0, 1 - (f.st - 0.45) / 0.8);
    drawFrame(g, at, fr, x, f.y, f.face > 0, 1, 0.35 + 0.65 * fade);
    if (Math.floor(f.st * 30) % 2 === 0) { g.globalAlpha = 0.45 * (0.5 + 0.5 * fade); drawFrame(g, silhouette(at, '#ffffff'), fr, x, f.y, f.face > 0); g.globalAlpha = 1; }
    return;
  }
  const alpha = f.fade;
  const clip = A.clipY !== undefined && f.state !== 'dying' && f.state !== 'dead' && f.state !== 'yanked';
  if (clip) { g.save(); g.beginPath(); g.rect(x - 120, A.clipTop ?? 0, 240, A.clipY - (A.clipTop ?? 0)); g.clip(); }
  // soft shadow on the ground
  if (!clip && f.state !== 'dead') { g.fillStyle = 'rgba(40,15,10,0.28)'; g.beginPath(); g.ellipse(x, (f.plat ? f.plat.y : GROUND) + 2, f.kind === 'rider' || f.state === 'mount' || f.state === 'mstand' ? 60 : 24, 5, 0, 0, Math.PI * 2); g.fill(); }
  const y = f.y + (f.state === 'window' ? f.popY : 0) + yOff;
  if (at) {
    if (BOSS2_KINDS.has(f.kind) && game?.b2) boss2Glow(game, f, atD!, fr, x, y, flip);
    if (f.kind === 'boss' && f.phase && f.state === 'act') { g.globalAlpha = 0.35; drawFrame(g, silhouette(atD!, '#ff3060'), fr, x - f.face * 6, y, flip); g.globalAlpha = 1; }
    if (!f.dead && game) rim(game, atD, fr, x, y, flip, sc);
    drawFrame(g, atD!, fr, x, y, flip, sc, alpha);
    if (f.flash > 0 && !f.dead) { g.globalAlpha = (BOSS2_KINDS.has(f.kind) ? 0.28 : 0.55) * (f.flash / 0.12); drawFrame(g, silhouette(atD!, '#fff0b0'), fr, x, y, flip, sc); g.globalAlpha = 1; }
  } else { g.fillStyle = '#5a2a2a'; const b = f.box(); g.fillRect(b.x0 - cam, b.y0, b.x1 - b.x0, b.y1 - b.y0); }
  if (clip) g.restore();
  if (A.broke > 0 && f.kind === 'shield') A.broke = Math.max(0, A.broke - 1 / 60);
  if (A.doorHit > 0) A.doorHit = Math.max(0, A.doorHit - 1 / 60);
  if (A.bounty && !f.dead) {
    const B = BOUNTIES[A.bounty]; const ty = f.y - f.d.h * f.scale - 26 + Math.sin(t * 4) * 2;
    g.fillStyle = 'rgba(20,8,14,0.7)'; g.fillRect(x - 70, ty - 13, 140, 18); g.strokeStyle = '#ff4a3a'; g.lineWidth = 2; g.strokeRect(x - 70, ty - 13, 140, 18);
    text(B.name, x, ty, 7, '#ffd36b');
  }
  if (f.kind === 'sniper' && A.glint > 0 && !f.dead) {
    const mx = x + f.face * 84, my = f.y - 30; const k = 1 - A.glint / 1.1;
    g.strokeStyle = `rgba(255,60,50,${0.15 + k * 0.45})`; g.lineWidth = 1 + k; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(mx, my); g.lineTo(A.tx - cam, A.ty); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#fff6c0'; star(mx - f.face * 22, my - 4, 5 + Math.sin(t * 30) * 2 + k * 4, t * 6); g.fill();
    g.strokeStyle = `rgba(255,80,60,${0.5 + k * 0.5})`; g.lineWidth = 2; g.beginPath(); g.arc(A.tx - cam, A.ty, 18 - k * 8, 0, Math.PI * 2); g.stroke();
  }
  if (f.kind === 'lasso' && A.wind > 0 && !f.dead) { g.strokeStyle = '#d8b878'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(x - f.face * 4, f.y - 128, 30, 8, Math.sin(t * 20) * 0.3, 0, Math.PI * 2); g.stroke(); }
  if (f.kind === 'gatling' && A.spin > 0 && !f.dead) { g.fillStyle = '#ffd36b'; star(x + f.face * 70, f.y - 62, 4 + Math.sin(t * 40) * 2, t * 30); g.fill(); }
  if (f.marked) {
    const b = f.box(); const cx = x, cy = (b.y0 + b.y1) / 2 - 10; const r = 18 + Math.sin(t * 14) * 3;
    g.strokeStyle = '#ff3a3a'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.moveTo(cx - r - 6, cy); g.lineTo(cx + r + 6, cy); g.moveTo(cx, cy - r - 6); g.lineTo(cx, cy + r + 6); g.stroke();
  }
}
// wind-ups flash gold over the boss before a move; Calavera's parry stance glows pink (stop shooting!), and a sister in a rage burns red
function boss2Glow(gm: Game, f: Foe, at: AtlasX, fr: number, x: number, y: number, flip: boolean) {
  const B = (f as any).b; if (!B || f.dead) return;
  if (gm.b2!.rage && f.state === 'act') { g.globalAlpha = 0.3 + 0.1 * Math.sin(t * 12); drawFrame(g, silhouette(at, '#ff3020'), fr, x - f.face * 5, y, flip); g.globalAlpha = 1; }
  if (f.kind === 'thorne' && gm.b2!.vent > 0) { g.globalAlpha = 0.25 + 0.2 * Math.sin(t * 24); drawFrame(g, silhouette(at, '#ff5a2a'), fr, x, y, flip); g.globalAlpha = 1; }
  if (B.move === 'parry' && B.tell <= 0) {
    g.globalAlpha = 0.45 + 0.25 * Math.sin(t * 20); drawFrame(g, silhouette(at, '#ff7ad0'), fr, x, y - 2, flip, 1.04); g.globalAlpha = 1;
    g.fillStyle = '#ffd6f0'; star(x + f.face * 30, y - 84, 5 + Math.sin(t * 30) * 2, t * 8); g.fill();
  }
  if (B.move && B.tell > 0) { g.fillStyle = '#ffd36b'; star(x, y - f.d.h - 22, 6 + Math.sin(t * 40) * 2, t * 10); g.fill(); g.strokeStyle = '#a0600a'; g.lineWidth = 1; g.stroke(); }
}
// Garnet's charge: the path she's about to take shows on the ground while she scrapes her boot
function drawChargeLane(gm: Game, cam: number) {
  for (const f of gm.b2!.foes) {
    const B = (f as any).b, A = f as any; if (f.dead || !B || B.tell <= 0) continue;
    if (B.move === 'deadeye') {
      // her sight line: thin and red while it tracks you, then bright and flashing once it locks
      const m = gm.b2!.muzzle(f), a = A.aimA ?? 0, L = 1300; const lock = B.tell <= 0.38; const fl = Math.floor(t * 24) % 2;
      g.strokeStyle = lock ? (fl ? 'rgba(255,255,255,0.95)' : 'rgba(255,40,30,0.95)') : `rgba(255,30,30,${0.6 + 0.3 * Math.sin(t * 30)})`; g.lineWidth = lock ? 3.5 : 2.2;
      g.beginPath(); g.moveTo(m.x - cam, m.y); g.lineTo(m.x - cam + Math.cos(a) * L, m.y + Math.sin(a) * L); g.stroke();
      g.fillStyle = lock ? '#fff' : '#ff3a2a'; g.beginPath(); g.arc(m.x - cam, m.y, lock ? 5 : 3, 0, Math.PI * 2); g.fill();
      continue;
    }
    if (B.move === 'bigbomb') {
      const x = A.bx - cam, pulse = 0.5 + 0.5 * Math.sin(t * 22), k = 1 - B.tell / 1.3;
      g.fillStyle = `rgba(255,50,30,${0.15 + 0.25 * k + 0.1 * pulse})`; g.beginPath(); g.ellipse(x, GROUND + 2, 160, 20, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = `rgba(255,211,107,${0.5 + 0.4 * pulse})`; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#ffd36b'; star(x, GROUND - 40 - 6 * pulse, 9, t * 8); g.fill();
      continue;
    }
    if (B.move !== 'charge') continue;
    const x = f.x - cam, len = Math.min(460, f.face > 0 ? gm.b2!.x1 - f.x : f.x - gm.b2!.x0); const pulse = 0.5 + 0.5 * Math.sin(t * 30);
    g.fillStyle = `rgba(255,70,30,${0.28 + 0.2 * pulse})`; g.fillRect(f.face > 0 ? x : x - len, GROUND - 4, len, 12);
    g.fillStyle = `rgba(255,210,110,${0.5 + 0.4 * pulse})`;
    for (let d = 40; d < len; d += 46) { const cx = x + f.face * d; g.beginPath(); g.moveTo(cx - f.face * 10, GROUND - 4); g.lineTo(cx + f.face * 8, GROUND + 2); g.lineTo(cx - f.face * 10, GROUND + 8); g.closePath(); g.fill(); }
  }
}
// Ruby's last stand: burning beams off the headframe. A shadow and a glowing ring first, then the beam drops, lands and burns
function drawBeams(gm: Game, cam: number) {
  for (const P of gm.b2!.beams) {
    if (P.t < 0) continue; const x = P.x - cam; const pulse = 0.5 + 0.5 * Math.sin(t * 26);
    if (P.t < P.warn) {
      const k = P.t / P.warn;
      g.fillStyle = `rgba(20,8,8,${0.25 + 0.4 * k})`; g.beginPath(); g.ellipse(x, GROUND + 2, 26 + 40 * k, 5 + 3 * k, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = `rgba(255,${120 + 90 * pulse},50,${0.5 + 0.4 * k})`; g.lineWidth = 2; g.beginPath(); g.ellipse(x, GROUND + 2, 70, 9, 0, 0, Math.PI * 2); g.stroke();
      continue;
    }
    const fall = Math.min(1, (P.t - P.warn) / 0.22); const y = -60 + (GROUND - 12 + 60) * fall * fall;
    const rot = fall < 1 ? P.rot + (1 - fall) * 0.8 : P.rot * 0.25;
    const burnK = fall < 1 ? 1 : Math.max(0, 1 - (P.t - P.warn - 0.22) / P.burn);
    g.save(); g.translate(x, y); g.rotate(rot);
    g.fillStyle = '#1e0e08'; g.fillRect(-68, -13, 136, 26);
    g.fillStyle = '#7a4a2a'; g.fillRect(-65, -10, 130, 20); g.fillStyle = '#a0683a'; g.fillRect(-65, -10, 130, 5);
    g.fillStyle = '#2a140c'; for (const bx of [-40, -6, 28]) g.fillRect(bx, -10, 3, 20);
    // charred, glowing ends and flames along the top
    g.fillStyle = `rgba(255,${110 + 80 * pulse},30,${0.85 * burnK})`; g.fillRect(-65, -10, 10, 20); g.fillRect(55, -10, 10, 20);
    for (let i = -3; i <= 3; i++) { const fx = i * 18, fh = (14 + 10 * Math.sin(t * 30 + i * 2.1 + P.x)) * burnK; g.fillStyle = `rgba(255,${150 + 60 * Math.sin(t * 20 + i)},40,0.9)`; g.beginPath(); g.moveTo(fx - 9, -9); g.quadraticCurveTo(fx - 4, -9 - fh * 0.6, fx, -9 - fh); g.quadraticCurveTo(fx + 4, -9 - fh * 0.6, fx + 9, -9); g.fill(); }
    g.restore();
  }
}
// Ezekiel's sermon: the ground glows and cracks where a column of fire is about to burst up
function drawPillars(gm: Game, cam: number) {
  for (const P of gm.b2!.pillars) {
    const x = P.x - cam; if (P.t >= P.warn) {
      const k = Math.min(1, (P.t - P.warn) / 0.12) * Math.min(1, (P.warn + P.burn - P.t) / 0.2);
      const gr = g.createLinearGradient(0, GROUND - 190, 0, GROUND); gr.addColorStop(0, 'rgba(255,120,30,0)'); gr.addColorStop(0.4, `rgba(255,140,40,${0.55 * k})`); gr.addColorStop(1, `rgba(255,230,120,${0.85 * k})`);
      g.fillStyle = gr; g.fillRect(x - 30, GROUND - 190, 60, 192); continue;
    }
    if (P.t < 0) continue;
    const k = P.t / P.warn; const pulse = 0.5 + 0.5 * Math.sin(t * 30);
    g.fillStyle = `rgba(255,${120 + 80 * pulse},40,${0.25 + 0.45 * k})`; g.beginPath(); g.ellipse(x, GROUND + 2, 30 + 8 * k, 6 + 2 * k, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(255,220,120,${0.4 + 0.5 * k})`; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 22, GROUND); g.lineTo(x - 6, GROUND - 4); g.lineTo(x + 4, GROUND + 1); g.lineTo(x + 20, GROUND - 3); g.stroke();
  }
}
// low sun on the right: a thin orange rim on everyone's sun-facing side during the ride and the train chase
function rimK(gm: Game): number { const bf = gm.bf; return bf && (bf.ride || bf.chase) ? Math.max(0, 0.5 - bf.scen.dusk * 0.42) : 0; }
function rim(gm: Game, A: any, fr: number, x: number, y: number, flip: boolean, s = 1) {
  const k = rimK(gm); if (k <= 0.02 || !A) return;
  g.globalAlpha = k; drawFrame(g, silhouette(A, '#ff9a3a'), fr, x + 2, y - 1, flip, s); g.globalAlpha = 1;
}
// in the wind of the ride and the train, Deuce's red neck-scarf streams out behind him (always to the left: you're going right)
function scarf(gm: Game, h: Hero, A: any, fr: number, x: number, y: number, flip: boolean, horse = false, k = 1) {
  const al = ART.atlas.alongside; if (h.id !== 'deuce' || !al || !A || !h.alive || !gm.bf || !(gm.bf.ride || gm.bf.chase)) return;
  const f = A.frames[fr]; if (!f) return; const top = y - f[5] * k;
  const nx = horse ? x + (h.face > 0 ? -8 : -18) * k : x + (flip ? 6 : -6), ny = top + f[3] * k * (horse ? 0.21 : 0.2);
  const i = 10 + (Math.floor(t * 14) % 3), sf = al.frames[i], sc = 0.3 * k;
  drawFrame(g, al, i, nx - (sf[2] - 8 - sf[4]) * sc, ny + sf[3] * sc * 0.5, false, sc);
}
function drawHero(h: Hero, gm: Game, cam: number) {
  if (h.out) return;
  const x = h.x - cam;
  if (h.alive) { g.fillStyle = 'rgba(40,15,10,0.3)'; g.beginPath(); g.ellipse(x, (h.plat ? h.plat.y : GROUND) + 2, 22, 5, 0, 0, Math.PI * 2); g.fill(); }
  // ropes
  const hand = { x: x + h.face * 18, y: h.y - 86 };
  if (h.swing) { const k = h.swing.hook; g.strokeStyle = '#d8b878'; g.lineWidth = 3; g.beginPath(); g.moveTo(hand.x, hand.y); g.lineTo(k.x - cam, k.y + 2); g.stroke(); }
  if (h.lasso) {
    const L = h.lasso; const f = Math.min(1, L.t / 0.18); const back = L.t > 0.24 ? Math.max(0, 1 - (L.t - 0.24) / 0.18) : 1; const k = f * back;
    const tx = hand.x + (L.tx - cam - hand.x) * k, ty = hand.y + (L.ty - hand.y) * k;
    g.strokeStyle = '#d8b878'; g.lineWidth = 3; g.beginPath(); g.moveTo(hand.x, hand.y); g.quadraticCurveTo((hand.x + tx) / 2, Math.min(hand.y, ty) - 30 * (1 - f), tx, ty); g.stroke();
    g.beginPath(); g.ellipse(tx, ty, 14, 9, 0.3, 0, Math.PI * 2); g.stroke();
  } else if (h.id === 'mars' && h.alive && h.state !== 'swing' && !h.onGround === false && Math.abs(h.vx) < 5 && h.frame === h.def.frames.idle) {
    // coiled lasso glint on her hip is in the art; nothing extra
  }
  let alpha = 1;
  if (h.alive && h.inv > 0 && h.state !== 'special' && Math.floor(t * 18) % 2) alpha = 0.4;
  const dodging = h.state === 'dash' || h.state === 'roll' || h.state === 'slide';
  if (h.trail.length) {
    // tinted afterimages in the hunter's colour (no white speed lines)
    const sil = silhouette(h.at, h.def.col);
    h.trail.forEach((p, i) => { g.globalAlpha = 0.12 + (i / h.trail.length) * 0.22; drawFrame(g, sil, h.state === 'roll' ? h.def.frames.crouch : p.f, p.x - cam, p.y, p.face < 0); });
    g.globalAlpha = 1;
  }
  const hat = ART.atlas.horses;
  if (gm.bf?.ride && hat && h.alive) {
    const base = h.id === 'deuce' ? 0 : 4; const stride = Math.floor(t * 11) % 3; let fr = h.firing > 0 ? base + 3 : base + stride;
    const bob = h.onGround ? Math.abs(Math.sin(t * 11 * Math.PI / 3)) * -3 : 0;
    // firing never stops the gallop: the horse keeps striding under the shooting rider
    const hf = ART.atlas.horsefire, hb = ART.atlas.horsesback, hbr = ART.atlas.horsebackrun; let A2 = hat;
    let lift = 0;
    if (h.face > 0 && h.firing > 0 && hf) { A2 = hf; const f0 = h.id === 'deuce' ? 0 : 3; fr = f0 + stride; lift = (hf.frames[f0][3] - hf.frames[fr][3]) * RIDE_K; } // keep the rider level; stretched strides are in the air
    // twisted round in the saddle, shooting back (the horse still gallops forward)
    if (h.face < 0) { if (hbr) { A2 = hbr; const f0 = h.id === 'deuce' ? 0 : 3; fr = f0 + stride; lift = (hbr.frames[f0][3] - hbr.frames[fr][3]) * RIDE_K; } else if (hb) { A2 = hb; fr = (h.id === 'deuce' ? 0 : 2) + (h.firing > 0.15 ? 1 : 0); } else fr = base + stride; }
    // drawn at the outlaw riders' size (the painted hero horses are bigger on the sheet)
    scarf(gm, h, A2, fr, x, h.y + bob + 4 - lift, false, true, RIDE_K);
    rim(gm, A2, fr, x, h.y + bob + 4 - lift, false, RIDE_K);
    drawFrame(g, A2, fr, x, h.y + bob + 4 - lift, false, RIDE_K, alpha);
    if (h.flash > 0) { g.globalAlpha = 0.6 * (h.flash / 0.3); drawFrame(g, silhouette(A2, '#ff4a4a'), fr, x, h.y + bob + 4 - lift, false, RIDE_K); g.globalAlpha = 1; }
  } else if (h.state === 'roll') {
    const rot = h.face * Math.min(1, h.st / 0.4) * Math.PI * 2;
    drawFrameX(g, h.at, h.def.frames.crouch, x, h.y, h.face < 0, 0.9, 0.9, rot, 1, 34);
  } else if (h.state === 'dash') drawFrameX(g, h.at, h.frame, x, h.y, h.face < 0, 1.06, 0.96, h.face * 0.12, 1);
  else if (h.legs >= 0 && h.alive) {
    // run-and-gun: running legs from the run cycle, aiming top half from the aim pose
    const hip = h.y - 50, bob = [0, -2, -3, 0, -2, -3][h.def.frames.run.indexOf(h.legs)] || 0;
    g.save(); g.beginPath(); g.rect(x - 90, hip - 2, 180, 80); g.clip(); rim(gm, h.at, h.legs, x, h.y, h.face < 0); drawFrame(g, h.at, h.legs, x, h.y, h.face < 0, 1, alpha); g.restore();
    g.save(); g.beginPath(); g.rect(x - 90, hip - 150, 180, 156); g.clip(); scarf(gm, h, h.at, h.frame, x, h.y + bob, h.face < 0); rim(gm, h.at, h.frame, x, h.y + bob, h.face < 0); drawFrame(g, h.at, h.frame, x, h.y + bob, h.face < 0, 1, alpha); g.restore();
  } else if (h.flip > 0 && h.alive && !h.onGround && h.firing <= 0) {
    // a tight tucked flip: small, fast, spinning round the middle of the body, easing out at the end
    const k = 1 - h.flip / 0.24; const e = 1 - (1 - k) * (1 - k); const rot = h.face * e * Math.PI * 2;
    drawFrameX(g, h.at, h.def.frames.crouch, x, h.y - 18, h.face < 0, 0.74, 0.74, rot, alpha, 30);
  } else if (h.recoil > 0 && h.alive) {
    // shotgun kick: she rocks back and the barrel jumps up, then settles
    const k = h.recoil * h.recoil; drawFrameX(g, h.at, h.frame, x - h.face * k * 7, h.y, h.face < 0, 1, 1, -h.face * k * 0.13, alpha, 0);
  } else { scarf(gm, h, h.at, h.frame, x, h.y, h.face < 0); rim(gm, h.at, h.frame, x, h.y, h.face < 0); drawFrame(g, h.at, h.frame, x, h.y, h.face < 0, 1, alpha); }
  if (dodging) { g.globalAlpha = 0.25 + 0.2 * Math.sin(t * 40); g.fillStyle = '#ffd36b'; star(x, h.y - 60, 5, t * 10); g.fill(); g.globalAlpha = 1; }
  if (h.flash > 0 && !dodging && !gm.bf?.ride) { g.globalAlpha = 0.6 * (h.flash / 0.3); drawFrame(g, silhouette(h.at, '#ff4a4a'), h.frame, x, h.y, h.face < 0); g.globalAlpha = 1; }
  // Mars charging the long shot
  if (h.id === 'mars' && h.charge > 0.25 && h.alive) {
    const m = gm.muzzle(h, h.aimX, h.aimY); const full = h.charge > 0.95; const p = Math.min(1, (h.charge - 0.25) / 0.7);
    g.fillStyle = full ? '#fff3a0' : '#ffd36b'; star(m.x - cam, m.y, 4 + p * 7 + (full ? Math.sin(t * 30) * 2 : 0), t * 4); g.fill();
    if (full) { g.strokeStyle = 'rgba(255,220,120,0.7)'; g.lineWidth = 2; g.beginPath(); g.arc(m.x - cam, m.y, 16 + Math.sin(t * 20) * 3, 0, Math.PI * 2); g.stroke(); }
  }
  if (h.state === 'downed' && h.alive) {
    const y = h.y - 100; const pulse = Math.floor(t * 4) % 2;
    text('HELP!', x, y - 14, 10, pulse ? '#ff5a5a' : '#ffd36b');
    g.strokeStyle = '#3a1820'; g.lineWidth = 6; g.beginPath(); g.arc(x, y + 20, 16, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#ff5a5a'; g.lineWidth = 3; g.beginPath(); g.arc(x, y + 20, 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, h.downT / 8)); g.stroke();
    if (h.reviveT > 0) { g.strokeStyle = '#7affb0'; g.lineWidth = 5; g.beginPath(); g.arc(x, y + 20, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, h.reviveT / 1.1)); g.stroke(); }
  }
  if (h.weapon && h.alive && h.state !== 'downed') { g.globalAlpha = 0.9; weaponIcon(h.weapon, x, h.y - 150, 0.55); g.globalAlpha = 1; }
  // player tag when two are playing
  if (gm.heroes.length > 1 && h.alive && h.state !== 'downed') {
    const y = h.y - 128 + Math.sin(t * 5) * 2; text(h.devId === 'cpu' ? 'CPU' : (h.idx + 1) + 'P', x, y, 8, h.def.col);
    g.fillStyle = h.def.col; g.beginPath(); g.moveTo(x - 4, y + 3); g.lineTo(x + 4, y + 3); g.lineTo(x, y + 8); g.fill();
  }
}
function drawBullets(gm: Game, cam: number) {
  for (const b of gm.bullets) {
    const x = b.x - cam, y = b.y; const sp = Math.hypot(b.vx, b.vy) || 1; const ux = b.vx / sp, uy = b.vy / sp;
    if (drawBossBullet(g, b, x, y, t)) continue;
    if (b.kind === 'pellet3') {
      const k = Math.max(0.3, 1 - b.t * 2.2);
      g.strokeStyle = `rgba(255,150,50,${0.55 * k})`; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - ux * 26, y - uy * 26); g.lineTo(x, y); g.stroke();
      g.strokeStyle = '#fff2b0'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - ux * 12, y - uy * 12); g.lineTo(x, y); g.stroke(); g.lineCap = 'butt';
      g.fillStyle = '#fff8d8'; g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill();
    } else if (b.kind === 'rep') {
      g.strokeStyle = 'rgba(122,214,255,0.55)'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - ux * 44, y - uy * 44); g.lineTo(x, y); g.stroke();
      g.strokeStyle = '#eaffff'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - ux * 24, y - uy * 24); g.lineTo(x, y); g.stroke(); g.lineCap = 'butt';
    } else if (b.kind === 'rope') {
      const B = b as any; const ox = B.from && !B.from.dead ? B.from.x + B.from.face * 20 - cam : B.ox - cam, oy = B.from && !B.from.dead ? B.from.y - 110 : B.oy;
      g.strokeStyle = '#d8b878'; g.lineWidth = 3; g.beginPath(); g.moveTo(ox, oy); g.quadraticCurveTo((ox + x) / 2, Math.min(oy, y) - 30, x, y); g.stroke();
      g.beginPath(); g.ellipse(x, y, 16, 10, b.t * 9, 0, Math.PI * 2); g.stroke();
    } else if (b.kind === 'hdyn') {
      const blink = (b.fuse || 0) < 0.4 && Math.floor(t * 20) % 2;
      if (drawProp(g, ART.atlas.props, PROP.bundle, x, y, 0.44, b.t * 11)) { if (blink) { g.fillStyle = 'rgba(255,60,40,0.5)'; g.beginPath(); g.arc(x, y, 17, 0, Math.PI * 2); g.fill(); } } else {
      g.save(); g.translate(x, y); g.rotate(b.t * 11);
      for (let i = -1; i <= 1; i++) { g.fillStyle = '#b8282a'; g.fillRect(-11, -7 + i * 5, 22, 4); }
      g.fillStyle = '#c9a060'; g.fillRect(-2, -9, 4, 16); g.restore();
      g.fillStyle = blink ? '#fff' : '#ffd36b'; star(x + 10, y - 8, 4.5, t * 20); g.fill(); }
    } else if (b.kind === 'deuce' || b.kind === 'mars' || b.kind === 'long') {
      const len = b.kind === 'long' ? 70 : b.kind === 'mars' ? 34 : 18; const w = b.kind === 'long' ? 7 : b.kind === 'mars' ? 4 : 3;
      g.strokeStyle = b.kind === 'long' ? 'rgba(255,190,80,0.55)' : 'rgba(255,170,60,0.5)'; g.lineWidth = w + 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x - ux * len, y - uy * len); g.lineTo(x, y); g.stroke();
      g.strokeStyle = '#fff2b0'; g.lineWidth = w; g.beginPath(); g.moveTo(x - ux * len * 0.6, y - uy * len * 0.6); g.lineTo(x, y); g.stroke(); g.lineCap = 'butt';
    } else if (b.kind === 'bullet' || b.kind === 'pellet') {
      g.strokeStyle = 'rgba(255,90,40,0.55)'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - ux * 14, y - uy * 14); g.lineTo(x, y); g.stroke(); g.lineCap = 'butt';
      g.fillStyle = '#ffd0a0'; g.beginPath(); g.arc(x, y, b.kind === 'pellet' ? 3 : 4, 0, Math.PI * 2); g.fill();
    } else if (b.kind === 'knife') {
      if (drawProp(g, ART.atlas.props, PROP.knife, x, y, 0.22, b.t * 18)) continue;
      g.save(); g.translate(x, y); g.rotate(b.t * 18); g.fillStyle = '#d8dce8'; g.fillRect(-10, -2, 14, 4); g.fillStyle = '#5a3020'; g.fillRect(4, -2.5, 7, 5); g.restore();
    } else if (b.kind === 'card') {
      if (drawProp(g, ART.atlas.props, PROP.cardBack, x, y, 0.3, b.t * 14)) continue;
      g.save(); g.translate(x, y); g.rotate(b.t * 14); g.fillStyle = '#fbf4e6'; g.fillRect(-6, -8, 12, 16); g.strokeStyle = '#1a0d14'; g.lineWidth = 1.5; g.strokeRect(-6, -8, 12, 16); g.fillStyle = '#c0182a'; g.beginPath(); g.arc(0, 0, 3, 0, Math.PI * 2); g.fill(); g.restore();
    } else if (b.kind === 'rkeg') {
      // a lit keg rolling at you: a warning strip on the ground ahead of it
      const dir = Math.sign(b.vx) || 1; const gy = GROUND + 2;
      const gr = g.createLinearGradient(x, 0, x + dir * 220, 0); gr.addColorStop(0, 'rgba(255,90,40,0.45)'); gr.addColorStop(1, 'rgba(255,90,40,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x + dir * 110, gy, 110, 6, 0, 0, Math.PI * 2); g.fill();
      if (!drawProp(g, ART.atlas.props, PROP.keg, x, y, 0.75, b.t * 9 * dir)) { g.save(); g.translate(x, y); g.rotate(b.t * 9 * dir); g.fillStyle = '#b8282a'; g.beginPath(); g.ellipse(0, 0, 20, 20, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#3a2016'; g.fillRect(-20, -4, 40, 8); g.restore(); }
      g.fillStyle = Math.floor(t * 20) % 2 ? '#fff' : '#ffd36b'; star(x - dir * 6, y - 22, 5, t * 20); g.fill();
    } else if (b.kind === 'dyn') {
      const blink = (b.fuse || 0) < 0.6 && Math.floor(t * 20) % 2;
      const M = b as any;
      if (M.mx !== undefined) {
        // where a boss's stick will land, then the reach of its blast as the fuse burns down
        const pulse = 0.5 + 0.5 * Math.sin(t * 24);
        if (!b.bounced && M.big) { const mx = M.mx - cam; g.fillStyle = `rgba(255,50,30,${0.25 + 0.2 * pulse})`; g.beginPath(); g.ellipse(mx, M.my + 2, 160, 20, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#ffd36b'; g.lineWidth = 2; g.stroke(); }
        else if (!b.bounced) { const mx = M.mx - cam; g.strokeStyle = `rgba(255,${150 + 80 * pulse},60,0.85)`; g.lineWidth = 2; g.beginPath(); g.ellipse(mx, M.my + 2, 26 + 6 * pulse, 6, 0, 0, Math.PI * 2); g.stroke(); g.fillStyle = 'rgba(255,90,40,0.22)'; g.fill(); }
        else { const k = 1 - Math.max(0, b.fuse || 0) / 1.7; g.fillStyle = `rgba(255,70,30,${0.12 + 0.3 * k * (0.6 + 0.4 * pulse)})`; const R = M.big ? 160 : 96; g.beginPath(); g.ellipse(x, b.y + 10, R, R / 8, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = `rgba(255,200,90,${0.35 + 0.5 * k})`; g.lineWidth = 2; g.stroke(); }
      }
      if (drawProp(g, ART.atlas.props, PROP.dyn, x, y, 0.36, (b.bounced ? 0 : b.t * 9) + Math.PI / 2)) { if (blink) { g.fillStyle = 'rgba(255,60,40,0.5)'; g.beginPath(); g.arc(x, y, 15, 0, Math.PI * 2); g.fill(); } continue; }
      g.save(); g.translate(x, y); g.rotate(b.bounced ? 0 : b.t * 9);
      g.fillStyle = '#b8282a'; g.fillRect(-12, -4, 24, 8); g.fillStyle = '#2a1a14'; g.fillRect(-4, -4, 3, 8); g.fillRect(3, -4, 3, 8); g.restore();
      g.fillStyle = blink ? '#fff' : '#ffd36b'; star(x + 12, y - 6, 4, t * 20); g.fill();
    }
  }
}
// soft round puffs for engine smoke and steam (a feathered edge reads as smoke; hard circles read as bubbles)
const puffs = new Map<string, HTMLCanvasElement>();
function puffImg(col: string): HTMLCanvasElement {
  let c = puffs.get(col); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d')!;
  const gr = q.createRadialGradient(28, 26, 2, 32, 32, 32); gr.addColorStop(0, col); gr.addColorStop(0.55, col + 'cc'); gr.addColorStop(1, col + '00');
  q.fillStyle = gr; q.fillRect(0, 0, 64, 64); puffs.set(col, c); return c;
}
function drawParts(gm: Game, cam: number) {
  for (const p of gm.parts) {
    const x = p.x - cam, y = p.y; const k = Math.max(0, p.life / p.max);
    switch (p.kind) {
      case 'flash': {
        const a = Math.atan2(p.vy, p.vx); const s = 14 * p.s;
        g.save(); g.translate(x, y); g.rotate(a);
        g.fillStyle = '#ff9a2a'; g.beginPath(); g.moveTo(0, -s * 0.35); g.lineTo(s * 1.4, 0); g.lineTo(0, s * 0.35); g.lineTo(s * 0.3, 0); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(s * 0.2, 0); g.lineTo(s * 0.6, -s * 0.6); g.lineTo(s * 0.5, 0); g.lineTo(s * 0.6, s * 0.6); g.closePath(); g.fill();
        g.fillStyle = '#fff6c0'; g.beginPath(); g.arc(s * 0.15, 0, s * 0.28, 0, Math.PI * 2); g.fill();
        g.restore(); break;
      }
      case 'puff': { const pc = puffImg(p.col || '#3e3036'); const r = p.s * (1.7 - k * 0.7); g.globalAlpha = Math.min(1, k * 1.4) * (p.col === '#ece4ec' ? 0.7 : 0.5); g.drawImage(pc, x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; break; }
      case 'smoke': g.globalAlpha = k * 0.45; g.fillStyle = p.col || '#d9c3a5'; g.beginPath(); g.arc(x, y, p.s * (1.6 - k * 0.6), 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; break;
      case 'shell': g.save(); g.translate(x, y); g.rotate(p.rot || 0); g.fillStyle = '#e8b04a'; g.fillRect(-3, -1.5, 6, 3); g.restore(); break;
      case 'spark': g.fillStyle = '#ffd36b'; g.fillRect(x - 1.5, y - 1.5, 3, 3); break;
      case 'cinder': g.globalAlpha = Math.min(1, k * 2); g.fillStyle = k > 0.55 ? '#ffd36b' : '#ff7a2a'; g.fillRect(x - p.s / 2, y - p.s / 2, p.s, p.s); g.globalAlpha = 1; break;
      case 'hat': { const al = ART.atlas.alongside; if (!al) break; g.save(); g.translate(x, y); g.rotate(p.rot || 0); g.globalAlpha = Math.min(1, k * 3); const f = al.frames[7 + (p.s | 0)]; drawFrame(g, al, 7 + (p.s | 0), 0, f[3] * 0.18, false, 0.36); g.globalAlpha = 1; g.restore(); break; }
      case 'star': g.globalAlpha = Math.min(1, k * 1.6); g.fillStyle = '#ffd34a'; star(x, y, p.s, p.rot || 0); g.fill(); g.strokeStyle = '#a0600a'; g.lineWidth = 1; g.stroke(); g.globalAlpha = 1; break;
      // an outlaw's gun glints as he lines up a shot: the twinkle grows until the shot comes (the reaction cue)
      case 'glint': { const r = p.s * (0.35 + 0.65 * (1 - k)); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.75 + 0.25 * Math.sin(t * 40); g.fillStyle = k < 0.35 ? '#ffb36a' : '#fff2c0';
        g.beginPath(); g.moveTo(x - r, y); g.lineTo(x, y - r * 0.16); g.lineTo(x + r, y); g.lineTo(x, y + r * 0.16); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(x, y - r * 0.7); g.lineTo(x + r * 0.12, y); g.lineTo(x, y + r * 0.7); g.lineTo(x - r * 0.12, y); g.closePath(); g.fill(); g.restore(); break; }
      case 'pop': g.strokeStyle = `rgba(255,220,110,${k})`; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5 + (1 - k) * 10, 0, Math.PI * 2); g.stroke(); break;
      case 'boom': {
        const r = p.s * (1.15 - k * 0.5);
        g.globalAlpha = Math.min(1, k * 1.5); g.fillStyle = '#ff7a2a'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(x, y, r * 0.6 * k + 4, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#fff0c0'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r * 1.3, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; break;
      }
      case 'chip': g.save(); g.translate(x, y); g.rotate(p.rot || 0); g.fillStyle = '#c08048'; g.fillRect(-p.s, -p.s / 2, p.s * 2, p.s); g.restore(); break;
      case 'plank': g.save(); g.translate(x, y); g.rotate(p.rot || 0); g.fillStyle = '#7a4424'; g.fillRect(-p.s, -2.5, p.s * 2, 5); g.fillStyle = '#a8683a'; g.fillRect(-p.s, -2.5, p.s * 2, 2); g.restore(); break;
      case 'wreck': { const ca = ART.atlas.crash; if (!ca) break; const fr = p.s | 0; g.save(); g.translate(x, y); g.rotate(p.rot || 0); g.globalAlpha = Math.min(1, k * 3); drawFrame(g, ca, fr, 0, ca.frames[fr][3] * 0.2, false, 0.4); g.globalAlpha = 1; g.restore(); break; }
      case 'debris': g.save(); g.translate(x, y); g.rotate(p.rot || 0); g.fillStyle = '#6a3a1a'; g.fillRect(-p.s, -p.s / 2, p.s * 2, p.s); g.restore(); break;
      case 'glass': g.save(); g.translate(x, y); g.rotate(p.rot || 0); g.globalAlpha = Math.min(1, k * 2); g.fillStyle = '#e8f6ff'; g.beginPath(); g.moveTo(-p.s, p.s * 0.6); g.lineTo(0, -p.s); g.lineTo(p.s * 0.7, p.s * 0.5); g.closePath(); g.fill(); g.strokeStyle = '#8ab8d0'; g.lineWidth = 1; g.stroke(); g.globalAlpha = 1; g.restore(); break;
      case 'fire': { const r = p.s * (0.5 + k * 0.6); g.globalAlpha = Math.min(1, k * 1.8); g.fillStyle = k > 0.6 ? '#ffe27a' : k > 0.3 ? '#ff8a2a' : '#c0301a'; g.beginPath(); g.moveTo(x - r, y); g.quadraticCurveTo(x - r * 0.6, y - r * 1.6, x, y - r * 2.4); g.quadraticCurveTo(x + r * 0.6, y - r * 1.6, x + r, y); g.closePath(); g.fill(); g.globalAlpha = 1; break; }
      case 'pcard': { g.save(); g.translate(x, y); g.rotate(p.rot || 0); g.scale(Math.cos((p.rot || 0) * 1.7) * p.s, p.s); g.globalAlpha = Math.min(1, k * 2); if (!drawProp(g, ART.atlas.props, PROP.cardBack, 0, 0, 0.27)) { g.fillStyle = '#fbf4e6'; g.fillRect(-6, -8, 12, 16); g.strokeStyle = '#1a0d14'; g.lineWidth = 1; g.strokeRect(-6, -8, 12, 16); g.fillStyle = p.col || '#c0182a'; g.beginPath(); g.arc(0, 0, 2.5, 0, Math.PI * 2); g.fill(); } g.globalAlpha = 1; g.restore(); if (p.y > GROUND - 4) { p.vy = 0; p.vx *= 0.9; p.y = GROUND - 4; p.g = 0; } break; }
      case 'drop': g.globalAlpha = Math.min(1, k * 2); g.fillStyle = '#bfe6ff'; g.beginPath(); g.arc(x, y, p.s, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; break;
      case 'petal': g.save(); g.translate(x, y); g.rotate(p.rot || 0); g.globalAlpha = Math.min(1, k * 2); g.fillStyle = (p.s | 0) % 2 ? '#e0304a' : '#ff7a9a'; g.beginPath(); g.ellipse(0, 0, p.s, p.s * 0.55, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; g.restore(); break;
      case 'tracer': g.strokeStyle = `rgba(255,80,60,${k})`; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + p.vx, y + p.vy); g.stroke(); break;
    }
  }
}
// the gallop across the desert between the town and the train
function drawRide(gm: Game, cam: number) {
  const R = gm.bf!.ride!; const off = R.scroll;
  const gr = g.createLinearGradient(0, GROUND - 10, 0, VH); gr.addColorStop(0, '#d0945a'); gr.addColorStop(0.4, '#a8653a'); gr.addColorStop(1, '#5a2c1c'); g.fillStyle = gr; g.fillRect(0, GROUND - 14, VW, VH - GROUND + 14);
  // mesas and saguaros drifting by in the middle distance (painted strips when the art is there)
  if (!ART.atlas.strips) {
  g.fillStyle = 'rgba(110,48,52,0.55)';
  for (let k = Math.floor(off * 0.5 / 520) - 1; k < (off * 0.5 + VW) / 520 + 1; k++) { const h = (k * 7919) % 97; const x = k * 520 - off * 0.5 + (h % 120); const w = 120 + (h % 80), hh = 50 + (h % 50); g.beginPath(); g.moveTo(x, GROUND - 14); g.lineTo(x + 18, GROUND - 14 - hh); g.lineTo(x + w - 18, GROUND - 14 - hh); g.lineTo(x + w, GROUND - 14); g.fill(); }
  g.fillStyle = 'rgba(60,70,40,0.8)';
  for (let k = Math.floor(off * 0.8 / 340) - 1; k < (off * 0.8 + VW) / 340 + 1; k++) { const h = (k * 4241) % 89; const x = k * 340 - off * 0.8 + (h % 140); const y = GROUND - 12; g.fillRect(x - 5, y - 70, 10, 70); g.fillRect(x - 22, y - 50, 8, 22); g.fillRect(x - 22, y - 32, 18, 7); g.fillRect(x + 14, y - 60, 8, 26); g.fillRect(x + 4, y - 40, 18, 7); }
  }
  // the trail: ruts, stones and sage whipping past
  g.strokeStyle = 'rgba(80,40,20,0.35)'; g.lineWidth = 2; for (const yy of [GROUND + 8, GROUND + 26]) { g.beginPath(); g.moveTo(0, yy); g.lineTo(VW, yy); g.stroke(); }
  for (let k = Math.floor(off / 70) - 1; k < (off + VW) / 70 + 1; k++) { const h = (k * 7919) % 97; const x = k * 70 - off + (h % 50); const y = GROUND + 12 + (h % 60); g.fillStyle = h % 3 ? 'rgba(90,100,40,0.6)' : 'rgba(70,35,20,0.5)'; g.fillRect(x, y, 8 + (h % 12), 3); }
  // the last carriage of the 4:15, pulling into view on the rails beyond the trail
  const tat = ART.atlas.train;
  if (tat && R.trainX < VW + 400) { const s2 = 212 / tat.frames[0][3]; g.fillStyle = '#6a4a3a'; g.fillRect(0, GROUND - 26, VW, 8); g.fillStyle = '#a8a8b8'; g.fillRect(0, GROUND - 26, VW, 2); drawFrame(g, tat, 2, R.trainX + Math.sin(t * 26) * 1.2, GROUND - 22, true, s2); }
  // logs and rocks on the trail
  for (const L of R.logs) {
    const x = L.x - cam; if (x < -80 || x > VW + 80) continue;
    g.fillStyle = 'rgba(40,15,10,0.35)'; g.beginPath(); g.ellipse(x, GROUND + 2, 46, 6, 0, 0, Math.PI * 2); g.fill();
    const PA = ART.atlas.props;
    if (PA) { const i = L.kind === 0 ? PROP.log : PROP.rock; const s = L.kind === 0 ? 0.85 : 0.78; drawProp(g, PA, i, x, GROUND + 3 - propH(PA, i) * s / 2, s); continue; }
    if (L.kind === 0) {
      g.fillStyle = '#1a0d14'; g.fillRect(x - 48, GROUND - 32, 96, 32); g.fillStyle = '#7a4424'; g.fillRect(x - 46, GROUND - 30, 92, 28); g.fillStyle = '#a8683a'; g.fillRect(x - 46, GROUND - 30, 92, 6);
      g.fillStyle = '#c99a6a'; g.beginPath(); g.ellipse(x - 46, GROUND - 16, 8, 15, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#5a3018'; g.lineWidth = 2; g.beginPath(); g.ellipse(x - 46, GROUND - 16, 4, 8, 0, 0, Math.PI * 2); g.stroke();
    } else {
      g.fillStyle = '#1a0d14'; g.beginPath(); g.moveTo(x - 36, GROUND); g.lineTo(x - 26, GROUND - 40); g.lineTo(x + 4, GROUND - 48); g.lineTo(x + 30, GROUND - 30); g.lineTo(x + 36, GROUND); g.fill();
      g.fillStyle = '#8a6a5a'; g.beginPath(); g.moveTo(x - 32, GROUND - 2); g.lineTo(x - 23, GROUND - 37); g.lineTo(x + 3, GROUND - 44); g.lineTo(x + 27, GROUND - 28); g.lineTo(x + 32, GROUND - 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(x - 18, GROUND - 36, 16, 5);
    }
  }
}
// red powder kegs: shoot them twice
function drawKegs(gm: Game, cam: number) {
  for (const k of gm.x.kegs) {
    const x0 = k.x - cam; if (x0 < -60 || x0 > VW + 60) continue;
    // the low trestle it sits on
    g.fillStyle = 'rgba(40,15,10,0.3)'; g.beginPath(); g.ellipse(x0, GROUND + 2, 30, 5, 0, 0, Math.PI * 2); g.fill();
    const PA = ART.atlas.props;
    if (PA) drawProp(g, PA, PROP.trestle, x0, GROUND + 1 - propH(PA, PROP.trestle) * 0.46 / 2, 0.46);
    else { g.fillStyle = '#3a2016'; g.fillRect(x0 - 26, GROUND - 28, 52, 6); g.fillRect(x0 - 22, GROUND - 24, 6, 24); g.fillRect(x0 + 16, GROUND - 24, 6, 24);
    g.fillStyle = '#8a5230'; g.fillRect(x0 - 26, GROUND - 28, 52, 2); }
    if (k.dead) { g.fillStyle = '#1a0d14'; for (let i = 0; i < 4; i++) g.fillRect(x0 - 20 + i * 11, GROUND - 32 - (i % 2) * 4, 8, 4); continue; }
    const x = x0 + (k.hitT > 0 ? Math.sin(k.hitT * 120) * 2 : 0); const cy = k.y - 32;
    if (PA) { drawProp(g, PA, k.hp < 2 ? PROP.kegCrack : PROP.keg, x, cy, 1); if (k.hitT > 0) { g.globalAlpha = k.hitT * 4; g.fillStyle = '#fff0b0'; g.beginPath(); g.ellipse(x, cy, 23, 31, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; } continue; }
    g.fillStyle = '#1a0d14'; g.beginPath(); g.ellipse(x, cy, 26, 34, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = k.hp < 2 ? '#9a2020' : '#b8282a'; g.beginPath(); g.ellipse(x, cy, 23, 31, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x - 15, cy - 22, 5, 44);
    g.fillStyle = '#3a2016'; g.fillRect(x - 24, cy - 20, 48, 5); g.fillRect(x - 24, cy + 15, 48, 5);
    g.fillStyle = '#c9a060'; g.fillRect(x - 24, cy - 20, 48, 1.5); g.fillRect(x - 24, cy + 15, 48, 1.5);
    text('XXX', x, cy + 5, 8, '#ffd36b', 'center', '#3a0a0a');
    if (k.hp < 2) { g.strokeStyle = '#1a0d14'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 5, cy - 28); g.lineTo(x + 10, cy - 14); g.lineTo(x + 3, cy - 6); g.stroke(); }
    if (k.hitT > 0) { g.globalAlpha = k.hitT * 4; g.fillStyle = '#fff0b0'; g.beginPath(); g.ellipse(x, cy, 23, 31, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }
  }
}
// little drawn icons for the three pickup guns (also used on the HUD)
function weaponIcon(w: string, x: number, y: number, s = 1) {
  const PA = ART.atlas.props;
  if (PA) { const i = w === 'scatter' ? PROP.scatter : w === 'repeater' ? PROP.repeater : PROP.bundle; drawProp(g, PA, i, x, y, s * (i === PROP.bundle ? 0.5 : 0.5)); return; }
  g.save(); g.translate(x, y); g.scale(s, s);
  if (w === 'scatter') {
    g.fillStyle = '#1a0d14'; g.fillRect(-24, -6, 34, 7); g.fillStyle = '#6a7080'; g.fillRect(-22, -5, 30, 2); g.fillRect(-22, -2, 30, 2);
    g.fillStyle = '#7a4424'; g.beginPath(); g.moveTo(8, -6); g.lineTo(24, -3); g.lineTo(24, 6); g.lineTo(8, 2); g.closePath(); g.fill(); g.strokeStyle = '#1a0d14'; g.lineWidth = 1.5; g.stroke();
  } else if (w === 'repeater') {
    g.fillStyle = '#1a0d14'; g.fillRect(-26, -5, 38, 5); g.fillStyle = '#8a90a0'; g.fillRect(-25, -4, 36, 2);
    g.fillStyle = '#c9a040'; g.fillRect(4, -5, 8, 7); g.strokeStyle = '#1a0d14'; g.lineWidth = 1.5; g.beginPath(); g.arc(8, 5, 4, 0, Math.PI); g.stroke();
    g.fillStyle = '#7a4424'; g.beginPath(); g.moveTo(12, -5); g.lineTo(26, -2); g.lineTo(26, 6); g.lineTo(12, 2); g.closePath(); g.fill(); g.stroke();
  } else {
    for (let i = -1; i <= 1; i++) { g.fillStyle = '#1a0d14'; g.fillRect(-12, -9 + i * 7, 24, 7); g.fillStyle = '#c0282a'; g.fillRect(-11, -8 + i * 7, 22, 5); }
    g.fillStyle = '#c9a060'; g.fillRect(-3, -12, 6, 22);
    g.strokeStyle = '#d8b878'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(11, -8); g.quadraticCurveTo(18, -16, 20, -10); g.stroke();
    g.fillStyle = '#ffd36b'; star(20, -10, 3.5, t * 12); g.fill();
  }
  g.restore();
}
function drawPickups(gm: Game, cam: number) {
  const pr = ART.atlas.rider;
  for (const p of gm.pickups) {
    const x = p.x - cam, y = p.y - (p.onGround ? 4 + Math.sin(t * 5 + p.x) * 3 : 0);
    if (p.t > 9 && Math.floor(t * 12) % 2) continue;
    g.fillStyle = 'rgba(255,220,120,0.25)'; g.beginPath(); g.arc(x, y - 16, 22 + Math.sin(t * 6) * 3, 0, Math.PI * 2); g.fill();
    if (p.kind === 'gun') {
      const w = (['scatter', 'repeater', 'dynb'] as const)[p.val];
      g.fillStyle = 'rgba(20,8,14,0.55)'; g.beginPath(); g.arc(x, y - 16, 20, 0, Math.PI * 2); g.fill();
      g.strokeStyle = WEAPONS[w].col; g.lineWidth = 2; g.beginPath(); g.arc(x, y - 16, 20, 0, Math.PI * 2); g.stroke();
      weaponIcon(w, x, y - 16, 0.8); text(WEAPONS[w].name, x, y - 42, 6, WEAPONS[w].col);
      continue;
    }
    if (p.kind === 'range') {
      if (!drawProp(g, ART.atlas.props, PROP.barrel, x, y - 16, 0.42, Math.sin(t * 3) * 0.08)) { g.fillStyle = '#1a0d14'; g.fillRect(x - 22, y - 20, 44, 8); g.fillStyle = '#ffd36b'; star(x, y - 16, 7, t * 6); g.fill(); }
      text('LONG BARREL', x, y - 42, 6, '#ffd36b'); continue;
    }
    if (pr) drawFrame(g, pr, p.kind === 'money' ? 8 : p.kind === 'heart' ? 10 : 11, x, y, false, p.kind === 'money' ? 0.4 : 0.36);
    else { g.fillStyle = p.kind === 'heart' ? '#e8383a' : p.kind === 'pip' ? '#7ad6ff' : '#e8b04a'; g.beginPath(); g.arc(x, y - 14, 12, 0, Math.PI * 2); g.fill(); }
  }
}
function drawHUD(gm: Game) {
  g.fillStyle = 'rgba(20,8,14,0.72)'; g.fillRect(0, 0, VW, 62);
  g.fillStyle = '#e8b04a'; g.fillRect(0, 62, VW, 2);
  for (let i = 0; i < 2; i++) {
    const h = gm.heroes[i]; const right = i === 1; const x0 = right ? VW - 12 : 12;
    if (!h) {
      const a = Math.floor(t * 2) % 2 ? 1 : 0.35; g.globalAlpha = a; text('2P PRESS START', x0, 28, 10, '#ffe08a', right ? 'right' : 'left'); g.globalAlpha = 1;
      text('TO JOIN', x0, 46, 8, '#c9a080', right ? 'right' : 'left');
      continue;
    }
    const fx = right ? x0 - 46 : x0; face(h.id, fx, 8, 46, h.out || !h.alive);
    const tx = right ? fx - 10 : fx + 56; const al: CanvasTextAlign = right ? 'right' : 'left'; const dir = right ? -1 : 1;
    text(h.def.name, tx, 20, 10, h.def.col, al);
    text('x' + Math.max(0, h.lives), tx + dir * 74, 20, 8, '#fff', al);
    if (h.out) {
      const a = Math.floor(t * 2) % 2 ? 1 : 0.35; g.globalAlpha = a; text('PRESS START', tx, 42, 9, '#ffe08a', al); g.globalAlpha = 1;
      continue;
    }
    for (let k = 0; k < h.maxHp; k++) heart(tx + dir * (8 + k * 20), 26, 14, k < h.hp);
    for (let k = 0; k < 3; k++) diamond(tx + dir * (96 + k * 16), 33, 7, h.pips - k);
    text(money(h.score), tx, 56, 8, '#ffe08a', al);
    if (h.weapon) { const W = WEAPONS[h.weapon]; const wx = tx + dir * 175; weaponIcon(h.weapon, wx, 20, 0.6); text(String(h.ammo), wx + dir * 26, 25, 9, W.col, al); }
    if (h.combo >= 2) { const m = gm.x.mult(h); const cx = tx + dir * 175; const k = Math.max(0, Math.min(1, h.comboT / 3.2)); text('COMBO ' + h.combo + (m > 1 ? '  x' + m.toFixed(1) : ''), cx - dir * 10, 46, 7, m > 1 ? '#ffd36b' : '#c9a080', right ? 'right' : 'left'); g.fillStyle = '#3a2028'; g.fillRect(right ? cx - 90 : cx - 10, 50, 100, 3); g.fillStyle = '#ffd36b'; g.fillRect(right ? cx + 10 - 100 * k : cx - 10, 50, 100 * k, 3); }
    if (h.longR && !drawProp(g, ART.atlas.props, PROP.barrel, tx + dir * 150, 36, 0.2)) text('LB', tx + dir * 150, 40, 7, '#ffd36b', al);
    if (h.idx === 0 && gm.god) text('GOD', tx + dir * 150, 56, 8, '#7affb0', al);
  }
  // centre: stage, timer and the wanted poster
  text(STAGE.name, VW / 2 - 40, 24, 10, '#fff');
  const s = Math.floor(gm.time); text(Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), VW / 2 - 40, 46, 10, '#ffd36b');
  const px = VW / 2 + 40, py = 6; g.fillStyle = '#e8d2a0'; g.fillRect(px, py, 42, 52); g.strokeStyle = '#5a3a20'; g.lineWidth = 2; g.strokeRect(px, py, 42, 52);
  text('WANTED', px + 21, py + 11, 5, '#5a1a10', 'center', '');
  const bat = STAGE.boss === 'boss' ? ART.atlas.boss : ART.atlas[STAGE.boss]; if (bat) { const f = bat.frames[0]; g.save(); g.beginPath(); g.rect(px + 5, py + 14, 32, 26); g.clip(); g.drawImage(bat.img, f[0] + f[4] - 20, f[1], 40, 34, px + 5, py + 14, 32, 27); g.restore(); if (gm.boss && (gm.b2 ? gm.b2.done : gm.boss.dead)) { g.strokeStyle = '#c0182a'; g.lineWidth = 3; g.beginPath(); g.moveTo(px + 6, py + 16); g.lineTo(px + 36, py + 40); g.moveTo(px + 36, py + 16); g.lineTo(px + 6, py + 40); g.stroke(); } }
  text(STAGE.boss === 'boss' ? '$5,000' : BOSS_INFO[STAGE.boss].reward, px + 21, py + 49, 5, '#5a1a10', 'center', '');
  const BB = gm.x.bounty;
  if (BB) {
    const bx = VW / 2 - 66, B = BOUNTIES[BB.key]; const py = 70; g.fillStyle = '#e8d2a0'; g.fillRect(bx, py, 132, 52); g.strokeStyle = '#c0182a'; g.lineWidth = 2; g.strokeRect(bx, py, 132, 52);
    text('WANTED', bx + 66, py + 13, 8, '#c0182a', 'center', '');
    text(B.name, bx + 66, py + 28, 6, '#3a1a10', 'center', '');
    text('$' + B.reward.toLocaleString('en-US'), bx + 66, py + 40, 6, '#5a1a10', 'center', '');
    const k = Math.max(0, BB.t / 32); g.fillStyle = '#5a3a20'; g.fillRect(bx + 8, py + 45, 116, 4); g.fillStyle = k < 0.3 && Math.floor(t * 6) % 2 ? '#ff4a3a' : '#c0182a'; g.fillRect(bx + 8, py + 45, 116 * k, 4);
  }
  // boss bar
  const b = gm.boss;
  if (b && (gm.b2 ? !gm.b2.done && gm.b2.hp > 0 : b.state !== 'dead') && !(gm.bf && gm.bf.cine > 0.5 && gm.bf.stage !== 'laststop')) {
    const f = gm.b2 ? gm.b2.hp / gm.b2.maxHp : Math.max(0, b.hp / FOE.boss.hp); const w = 420, x = (VW - w) / 2, y = VH - 30;
    text(STAGE.bossName, VW / 2, y - 8, 9, '#ffd36b');
    g.fillStyle = '#1a0d14'; g.fillRect(x - 3, y - 3, w + 6, 16); g.fillStyle = '#4a1020'; g.fillRect(x, y, w, 10);
    // delayed damage: a pale strip shows what the last shots took, holds a moment, then drains to the real bar
    { const L = bossLag; const dt = Math.min(0.1, Math.max(0, gm.time - L.at)); L.at = gm.time; if (L.of !== b || f >= L.v) { L.of = b; L.v = f; L.hold = 0; } else { if (!L.hold) L.hold = gm.time + 0.45; if (gm.time > L.hold) L.v = Math.max(f, L.v - 0.5 * dt); }
      if (L.v > f) { g.fillStyle = '#fff2d0'; g.fillRect(x, y, w * Math.min(1, L.v), 10); } }
    g.fillStyle = b.phase ? '#ff3a5a' : '#c0182a'; g.fillRect(x, y, w * f, 10); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x, y, w * f, 3);
  }
}
const bossLag: { of: unknown; v: number; hold: number; at: number } = { of: null, v: 1, hold: 0, at: 0 };
function drawGame(gm: Game) {
  const sh = gm.shake; const ox = sh ? (Math.random() - 0.5) * sh : 0, oy = sh ? (Math.random() - 0.5) * sh : 0;
  g.save(); g.translate(ox, oy);
  const cam = Math.round(gm.camX);
  const chase = gm.bf?.chase;
  const ride = gm.bf?.ride;
  // camera feel: a gentle bob in time with the gallop, the clack-clack of the rail joints, a punch-in as you land aboard
  if (ride && ride.leapT < 0) g.translate(0, Math.sin(t * Math.PI * 6.5) * 1.6);
  if (chase && gm.bf) {
    g.translate(0, gm.bf.scen.clack * 1.8);
    if (chase.t < 0.5) { const z = 1 + 0.07 * (1 - chase.t / 0.5) ** 2; g.translate(VW / 2, VH * 0.62); g.scale(z, z); g.translate(-VW / 2, -VH * 0.62); }
  }
  if (gm.sal.active) gm.sal.drawBack(g, t);
  else if (ride) { const bc = cam + Math.round(ride.scroll); drawSky(bc); drawSceneryBack(g, gm, t); drawRide(gm, cam); }
  else if (chase) {
    // B9: the camera drops into Silver Creek canyon after the runaway engine
    const cy = Math.round(gm.bf?.run?.camY || 0); if (cy) g.translate(0, -cy);
    const bc = cam + Math.round(chase.scroll); drawSky(bc); if (ART.atlas.strips) drawSceneryBack(g, gm, t); else drawFarTown(bc); drawChaseGround(g, gm, cam, t);
    drawWreck(g, gm, cam, t, false); drawChaseTrain(g, gm, cam, t); drawWreck(g, gm, cam, t, true); drawLoose(g, gm, cam, t);
  }
  else {
    drawSky(cam); if (gm.stage === 1) drawBgTrain(g, gm, cam); drawFarTown(cam); drawStreet(gm, cam); drawBuildings(gm, cam); gm.sal.drawStreet(g, cam, t); drawBossBack(g, gm, cam, t); drawStreetLife(g, gm, cam, t);
    drawTrain(g, gm, cam, t); drawFolk(g, gm, cam);
  }
  drawDim(g, gm);
  if (!chase) drawKegs(gm, cam);
  if (gm.b2) { drawPillars(gm, cam); drawChargeLane(gm, cam); drawBeams(gm, cam); }
  drawPickups(gm, cam);
  for (const f of gm.foes) if (f.dead) drawFoe(f, cam);
  for (const f of gm.foes) if (!f.dead) drawFoe(f, cam);
  for (const h of gm.heroes) drawHero(h, gm, cam);
  drawCovers(gm, cam);
  for (const h of gm.heroes) if (h.plat && gm.covers.some((c) => c.plat === h.plat)) drawHero(h, gm, cam);
  drawBossFront(g, gm, cam, t);
  if (ride || chase) drawSceneryFront(g, gm, t);
  drawBullets(gm, cam); drawParts(gm, cam);
  if (ride || chase) drawSceneryLight(g, gm, cam, t);
  if (STAGE.night && !ride && !chase) { g.fillStyle = `rgba(20,24,70,${STAGE.night})`; g.fillRect(-20, -20, VW + 40, VH + 40); }
  for (const m of gm.msgs) { g.globalAlpha = Math.min(1, m.t * 3); text(m.text, m.x - cam, m.y, 10, m.col); g.globalAlpha = 1; }
  g.restore();
  gm.sal.drawFade(g);
  if (gm.slowmo > 0 && !gm.bf?.run) { g.fillStyle = 'rgba(120,0,20,0.12)'; g.fillRect(0, 0, VW, VH); }
  drawHUD(gm);
  if (scene !== 'clear') drawBossOverlay(g, gm, t, text);
  if (gm.banner) {
    const bn = gm.banner; const a = Math.min(1, bn.t * 2, (3.2 - bn.t) * 4 + 0.2);
    g.globalAlpha = Math.max(0, a); g.fillStyle = 'rgba(20,8,14,0.6)'; g.fillRect(0, 200, VW, 96);
    g.fillStyle = '#e8b04a'; g.fillRect(0, 200, VW, 2); g.fillRect(0, 294, VW, 2);
    text(bn.text, VW / 2, 252, 34, bn.text === 'WANTED' ? '#ff4a3a' : '#ffd36b');
    text(bn.sub, VW / 2, 282, 12, '#fff'); g.globalAlpha = 1;
  }
  if (gm.lockWave < 0 && gm.waveI > 0 && !gm.boss && gm.msgs.some((m) => m.text === 'GO! >>')) { /* the GO message shows itself */ }
}

// ---------------------------------------------------------------- scenes
function devsPressed(devs: Device[], k: 'fireP' | 'jumpP' | 'startP') { return devs.find((d) => d.pad[k]); }
function updateTitle(devs: Device[]) {
  for (const d of devs) {
    if (d.pad.upP) { menuSel = (menuSel + MENU.length - 1) % MENU.length; sfx.chime('menuMove'); }
    if (d.pad.downP) { menuSel = (menuSel + 1) % MENU.length; sfx.chime('menuMove'); }
    if (menuSel === 7 && (d.pad.leftP || d.pad.rightP)) toggleDpad();
    if (menuSel === 6 && (d.pad.leftP || d.pad.rightP)) { stageSel = (stageSel - 1 + (d.pad.rightP ? 1 : STAGES.length - 1)) % STAGES.length + 1; sfx.chime('menuMove'); }
  }
  let pick: Device | undefined | 'tap' = devsPressed(devs, 'fireP') || devsPressed(devs, 'startP') || devsPressed(devs, 'jumpP');
  if (tap) { const i = Math.round((tap.y - MY0 + 6) / MDY); tap = null; if (i >= 0 && i < MENU.length) { menuSel = i; pick = 'tap'; } }
  if (!pick) return;
  sfx.chime('menuOk');
  const devId = pick === 'tap' ? (touch.active ? 'touch' : 'kbA') : pick.id;
  if (menuSel === 4) { scene = 'help'; return; }
  if (menuSel === 5) { openControls('title'); return; }
  if (menuSel === 6) { stageSel = stageSel % STAGES.length + 1; return; }
  if (menuSel === 7) { chooseDpad(!touchPref.dpad); return; }
  if (menuSel === 8) { goToArcade(); return; }
  if (menuSel !== 3 && stageSel > reached) stageSel = reached;
  testStage = menuSel === 3; need = menuSel === 2 ? 2 : 1; cpuMode = menuSel === 1;
  sel = [{ dev: devId, cur: 0, ok: false }]; selGo = -1; scene = 'select';
}
function drawTitle() {
  (window as any).FSB?.menu(); // full screen button, top right, while the title menu shows
  g.fillStyle = '#120810'; g.fillRect(0, 0, VW, VH);
  const im = ART.img.title;
  if (im) { const w = VW, h = (im.height / im.width) * w; g.drawImage(im, 0, 0, w, h); const gr = g.createLinearGradient(0, h - 90, 0, h); gr.addColorStop(0, 'rgba(18,8,16,0)'); gr.addColorStop(1, 'rgba(18,8,16,1)'); g.fillStyle = gr; g.fillRect(0, h - 90, w, 90); }
  text('THE HALCYON TERRITORY, 1889', VW / 2, 391, 9, '#e8b04a');
  MENU.forEach((m0, i) => {
    const m = i === 7 ? TOUCH_LBL() : i === 6 ? '< START AT: ' + STAGES[stageSel - 1].name + '  ' + STAGES[stageSel - 1].sub + (stageSel > reached ? '  (TEST STAGE ONLY)' : '') + ' >' : m0;
    const y = MY0 + i * MDY; const on = i === menuSel;
    if (on) { g.fillStyle = 'rgba(232,176,74,0.16)'; g.fillRect(VW / 2 - 190, y - 13, 380, 16); text('>', VW / 2 - 176, y, 11, '#ffd36b'); }
    text(m, VW / 2, y, 11, on ? '#ffd36b' : '#d8c0a0');
  });
  text('© 2026  HALCYON TERRITORY', VW - 12, VH - 6, 6, '#7a6050', 'right', '');
}
function updateHelp(devs: Device[]) { if (tap || devs.some((d) => d.pad.fireP || d.pad.jumpP || d.pad.startP)) { tap = null; scene = 'title'; sfx.chime('menuMove'); } }
function drawHelp() {
  g.fillStyle = '#120810'; g.fillRect(0, 0, VW, VH);
  text('HOW TO PLAY', VW / 2, 50, 18, '#ffd36b');
  const first = (k: Kind, a: Act) => bindName((BIND[k][a] || ['-'])[0]);
  const dirs = (k: Kind) => [first(k, 'up'), first(k, 'left'), first(k, 'down'), first(k, 'right')].map((x) => x.replace(' ARROW', '')).join(' ');
  const L = (k: Kind, a: Act) => bindLabel(k, a).split(' / ').slice(0, 2).join(' or ');
  const acts: [string, Act][] = [['FIRE', 'fire'], ['JUMP', 'jump'], ['SPECIAL', 'special'], ['SLIDE / DASH (x2 = ROLL)', 'move'], ['PAUSE / JOIN', 'start']];
  const rows: string[][] = [['', 'PLAYER 1', 'PLAYER 2', 'CONTROLLER'], ['MOVE / AIM', dirs('kbA'), dirs('kbB'), 'STICK / D-PAD'], ...acts.map(([n, a]) => [n, L('kbA', a), L('kbB', a), L('pad', a)])];
  rows.forEach((r, i) => { const y = 100 + i * 26; text(r[0], 250, y, 9, '#e8b04a', 'right'); for (let c = 1; c < 4; c++) text(r[c], 200 + c * 170, y, 9, i ? '#fff' : '#ffd36b'); });
  const tips = [
    'CHANGE ANY BUTTON OR KEY IN CONTROLS, ON THE TITLE SCREEN OR THE PAUSE MENU.',
    'AIM UP, DIAGONAL, OR DOWN IN THE AIR. DOWN + JUMP DROPS OFF A BALCONY.',
    'SLIDES, DASHES AND ROLLS CANNOT BE HIT. DUCK BEHIND BARRELS: THEY BREAK.',
    'DEUCE: RAPID TWIN REVOLVERS. HIS SLIDE KICKS OUTLAWS OVER.',
    'MARS: PIERCING RIFLE, HOLD FIRE FOR A LONG SHOT. UP + DASH THROWS HER',
    'LASSO: SWING FROM GLOWING RINGS OR YANK AN OUTLAW OFF HIS FEET.',
    'SHOOT DYNAMITE IN MID-AIR. GRAB $ BAGS, HEART CANTEENS AND DROPPED GUNS.',
    'FIRE UP CLOSE = PISTOL-WHIP. WHIP A KNIFE MAN AS HE LUNGES TO COUNTER.',
    'CHAIN KILLS FOR A COMBO MULTIPLIER. RED KEGS BLOW UP. SHOOT SIGNS DOWN.',
    'WANTED OUTLAWS RIDE OFF IF YOU ARE TOO SLOW. IN CO-OP, PICK YOUR PARTNER UP.',
    'FIVE STAGES, FIVE BOSSES. REACH A STAGE ONCE AND YOU CAN START THERE (START AT).',
  ];
  tips.forEach((s, i) => text(s, VW / 2, 284 + i * 20, 8, '#d8c0a0'));
  text('PRESS FIRE', VW / 2, VH - 24, 10, Math.floor(t * 2) % 2 ? '#ffd36b' : '#7a6050');
}
// ---------------------------------------------------------------- controls (remap) screen
const CTL_TABS: [Kind, string][] = [['pad', 'CONTROLLER'], ['kbA', 'KEYBOARD P1'], ['kbB', 'KEYBOARD P2']];
const ACT_NAME: Record<Act, string> = { up: 'UP / AIM UP', down: 'DOWN / CROUCH', left: 'LEFT', right: 'RIGHT', fire: 'SHOOT', jump: 'JUMP', move: 'SLIDE / DASH / ROLL', special: 'SPECIAL', start: 'PAUSE / JOIN' };
const ctlPadPrev = new Map<number, boolean[]>();
let ctlTab = 0, ctlSel = 0, ctlFrom: 'title' | 'game' = 'title', ctlCap = -1, ctlCapT = 0, ctlCool = 0, ctlMsg = '', ctlMsgT = 0;
function ctlRows(): (Act | 'reset' | 'back')[] {
  const base: Act[] = ['fire', 'jump', 'move', 'special', 'start'];
  return [...(CTL_TABS[ctlTab][0] === 'pad' ? base : ([...base, 'up', 'down', 'left', 'right'] as Act[])), 'reset', 'back'];
}
const CTL_Y0 = 160, CTL_DY = 27;
function openControls(from: 'title' | 'game') { ctlFrom = from; ctlPadPrev.clear(); scene = 'controls'; ctlSel = 0; ctlCap = -1; ctlCool = 0.2; takeNav(); }
function closeControls() { sfx.chime('menuMove'); ctlCap = -1; if (ctlFrom === 'game' && game) { scene = 'game'; paused = true; } else scene = 'title'; }
function ctlPick(i: number) {
  const r = ctlRows()[i]; const kind = CTL_TABS[ctlTab][0];
  if (r === 'back') { closeControls(); return; }
  sfx.chime('menuOk');
  if (r === 'reset') { resetBinds(kind); ctlMsg = 'DEFAULTS RESTORED'; ctlMsgT = 1.6; return; }
  if (kind === 'pad' && !padCount()) { ctlMsg = 'CONNECT A CONTROLLER AND PRESS ANY BUTTON ON IT'; ctlMsgT = 2.2; return; }
  ctlCap = i; ctlCapT = 6; captureReset();
}
function updateControls(devs: Device[], dt: number) {
  const nav = takeNav(); ctlMsgT = Math.max(0, ctlMsgT - dt);
  // controllers: A always picks and B always backs out here, whatever they are mapped to
  let padA = false, padB = false;
  for (const gp of navigator.getGamepads ? ((globalThis as typeof globalThis & { TrocaderoPad?: { read(): ReturnType<Navigator['getGamepads']> } }).TrocaderoPad?.read() ?? navigator.getGamepads()) : []) {
    if (!gp || !gp.connected) continue;
    const a = !!gp.buttons[0]?.pressed, b = !!gp.buttons[1]?.pressed; const pv = ctlPadPrev.get(gp.index) || [true, true];
    padA ||= a && !pv[0]; padB ||= b && !pv[1]; ctlPadPrev.set(gp.index, [a, b]);
  }
  const kind = CTL_TABS[ctlTab][0]; const rows = ctlRows();
  if (ctlCap >= 0) {
    ctlCapT -= dt;
    if (nav.includes('Escape') || tap || ctlCapT <= 0) { tap = null; ctlCap = -1; ctlCool = 0.25; sfx.chime('menuMove'); return; }
    const v = capture(kind);
    if (v !== null) { setBind(kind, rows[ctlCap] as Act, v); ctlMsg = ACT_NAME[rows[ctlCap] as Act] + ' = ' + bindName(v); ctlMsgT = 1.6; ctlCap = -1; ctlCool = 0.3; sfx.chime('menuOk'); }
    return;
  }
  if (ctlCool > 0) { ctlCool -= dt; tap = null; return; }
  const n = rows.length;
  let up = nav.includes('ArrowUp'), down = nav.includes('ArrowDown'), left = nav.includes('ArrowLeft'), right = nav.includes('ArrowRight');
  let ok = nav.includes('Enter') || nav.includes('NumpadEnter'), back = nav.includes('Escape');
  for (const d of devs) {
    if (d.id === 'kbB' && (up || down || left || right)) continue; // the arrows were already counted
    up ||= d.pad.upP; down ||= d.pad.downP; left ||= d.pad.leftP; right ||= d.pad.rightP;
    if (!d.id.startsWith('gp') && d.pad.fireP) ok = true;
  }
  if (padA) ok = true; if (padB) back = true;
  if (back) { closeControls(); return; }
  if (up) { ctlSel = (ctlSel + n - 1) % n; sfx.chime('menuMove'); }
  if (down) { ctlSel = (ctlSel + 1) % n; sfx.chime('menuMove'); }
  if (left || right) { ctlTab = (ctlTab + (right ? 1 : CTL_TABS.length - 1)) % CTL_TABS.length; ctlSel = Math.min(ctlSel, ctlRows().length - 1); sfx.chime('menuMove'); }
  if (tap) {
    const tp = tap; tap = null;
    if (tp.y > 76 && tp.y < 116) { const i = Math.floor((tp.x - (VW / 2 - 330)) / 220); if (i >= 0 && i < 3) { ctlTab = i; ctlSel = Math.min(ctlSel, ctlRows().length - 1); sfx.chime('menuMove'); } return; }
    const i = Math.round((tp.y - CTL_Y0) / CTL_DY); if (i >= 0 && i < ctlRows().length) { ctlSel = i; ctlPick(i); }
    return;
  }
  if (ok) ctlPick(ctlSel);
}
function drawControls() {
  g.fillStyle = '#120810'; g.fillRect(0, 0, VW, VH);
  text('CONTROLS', VW / 2, 54, 18, '#ffd36b');
  CTL_TABS.forEach(([, nm], i) => {
    const x = VW / 2 - 220 + i * 220; const on = i === ctlTab;
    g.fillStyle = on ? 'rgba(232,176,74,0.22)' : 'rgba(232,176,74,0.06)'; g.fillRect(x - 100, 80, 200, 30);
    g.fillStyle = on ? '#e8b04a' : '#5a4030'; g.fillRect(x - 100, on ? 108 : 109, 200, on ? 3 : 1);
    text(nm, x, 101, 10, on ? '#ffd36b' : '#a08070');
  });
  const kind = CTL_TABS[ctlTab][0];
  ctlRows().forEach((r, i) => {
    const y = CTL_Y0 + i * CTL_DY; const on = i === ctlSel;
    if (on) { g.fillStyle = 'rgba(232,176,74,0.14)'; g.fillRect(VW / 2 - 300, y - 17, 600, 23); text('>', VW / 2 - 286, y, 11, '#ffd36b'); }
    if (r === 'reset' || r === 'back') { text(r === 'reset' ? 'RESET DEFAULTS' : 'BACK', VW / 2, y, 11, on ? '#ffd36b' : '#d8c0a0'); return; }
    text(ACT_NAME[r], VW / 2 - 40, y, 10, on ? '#ffd36b' : '#e8b04a', 'right');
    const capt = ctlCap === i;
    text(capt ? (kind === 'pad' ? 'PRESS A BUTTON...' : 'PRESS A KEY...') : bindLabel(kind, r), VW / 2 + 10, y, 10, capt ? (Math.floor(t * 4) % 2 ? '#ff5a4a' : '#fff') : '#fff', 'left');
  });
  const foot = ctlCap >= 0 ? 'ESCAPE OR TAP TO CANCEL (' + Math.ceil(ctlCapT) + ')'
    : kind === 'pad' ? (padCount() ? 'STICK AND D-PAD ALWAYS MOVE AND AIM.  A PICKS, B GOES BACK.' : 'NO CONTROLLER FOUND: PRESS A BUTTON ON IT TO WAKE IT UP.')
    : 'ARROWS + ENTER ALWAYS WORK HERE.  ESCAPE GOES BACK.';
  text(foot, VW / 2, VH - 44, 8, '#a08070');
  text('PICK A ROW, THEN PRESS THE NEW BUTTON.  A BUTTON ALREADY IN USE SWAPS OVER.', VW / 2, VH - 24, 8, '#7a6050');
  if (ctlMsgT > 0) { g.globalAlpha = Math.min(1, ctlMsgT * 3); text(ctlMsg, VW / 2, 133, 9, '#7dff9a'); g.globalAlpha = 1; }
}
function updateSelect(devs: Device[], dt: number) {
  if (selGo >= 0) { selGo -= dt; if (selGo < 0) startGame(); return; }
  if (tap && tap.y > 478) { tap = null; diffSel = (diffSel + 1) % 3; sfx.chime('menuMove'); }
  if (tap) {
    const i = tap.x < VW / 2 ? 0 : 1; tap = null;
    if (tap === null && sel[0]) { sel[0].cur = i; sel[0].ok = true; sfx.chime('menuOk'); }
  }
  for (const d of devs) {
    const p = sel.find((s) => s.dev === d.id);
    if (p && !p.ok && (d.pad.upP || d.pad.downP)) { diffSel = (diffSel + (d.pad.downP ? 1 : 2)) % 3; sfx.chime('menuMove'); }
    if (!p) {
      if (sel.length < need && (d.pad.fireP || d.pad.startP)) { const taken = sel[0]?.cur ?? 0; sel.push({ dev: d.id, cur: 1 - taken, ok: false }); sfx.coinIn(); }
      continue;
    }
    if (!p.ok) {
      if (d.pad.leftP || d.pad.rightP) { p.cur = 1 - p.cur; sfx.chime('menuMove'); }
      if (d.pad.fireP || d.pad.startP) {
        if (sel.some((o) => o !== p && o.ok && o.cur === p.cur)) sfx.hurt('x');
        else { p.ok = true; sfx.chime('menuOk'); }
      }
      if (d.pad.jumpP) { if (sel.length === 1) { scene = 'title'; sfx.chime('menuMove'); return; } sel = sel.filter((s) => s !== p); }
    } else if (d.pad.jumpP) { p.ok = false; sfx.chime('menuMove'); }
  }
  if (sel.length >= need && sel.every((s) => s.ok)) selGo = 0.7;
}
function drawSelect() {
  g.fillStyle = '#120810'; g.fillRect(0, 0, VW, VH);
  drawSky(t * 40);
  g.fillStyle = 'rgba(18,8,16,0.55)'; g.fillRect(0, 0, VW, VH);
  text(testStage ? 'TEST STAGE: PICK A HUNTER' : 'PICK YOUR BOUNTY HUNTER', VW / 2, 46, 16, '#ffd36b');
  IDS.forEach((id, i) => {
    const d = HEROES[id]; const cx = VW / 2 + (i ? 1 : -1) * 220; const top = 74;
    const owners = sel.filter((s) => s.cur === i);
    g.fillStyle = owners.length ? 'rgba(60,20,30,0.85)' : 'rgba(30,14,24,0.7)'; g.fillRect(cx - 190, top, 380, 400);
    g.strokeStyle = owners.length ? (owners.some((o) => o.ok) ? '#ffd36b' : '#e8b04a') : '#5a3a40'; g.lineWidth = owners.length ? 4 : 2; g.strokeRect(cx - 190, top, 380, 400);
    face(id, cx - 172, top + 18, 120, !owners.length);
    const at = ART.atlas[id]; if (at) drawFrame(g, at, owners.some((o) => o.ok) ? d.frames.victory : d.frames.idle, cx + 110, top + 220, false, 1.35);
    text(d.name, cx - 40, top + 150 + 20, 16, d.col, 'left');
    const lines = id === 'deuce'
      ? ['TWIN NICKEL REVOLVERS', 'FAST, RAPID FIRE', 'SLIDE KICK, TAP TWICE: ROLL', 'SPECIAL: FAN THE HAMMER']
      : ['LEVER-ACTION RIFLE', 'SHOTS PIERCE, HOLD = LONG SHOT', 'UP + DASH: LASSO', 'SPECIAL: DEAD EYE'];
    lines.forEach((s, k) => text(s, cx - 172, top + 258 + k * 24, 8, '#fff', 'left'));
    const stat = (lab: string, v: number, k: number) => { const y = top + 362 + k * 16; text(lab, cx - 172, y, 7, '#e8b04a', 'left'); for (let n = 0; n < 5; n++) { g.fillStyle = n < v ? '#ffd36b' : '#3a2a30'; g.fillRect(cx - 80 + n * 22, y - 8, 18, 8); } };
    stat('SPEED', id === 'deuce' ? 5 : 3, 0); stat('RANGE', id === 'deuce' ? 2 : 5, 1);
    owners.forEach((o, k) => { const n = sel.indexOf(o) + 1; text(n + 'P' + (o.ok ? ' READY' : ''), cx + 120, top + 30 + k * 20, 10, o.ok ? '#7affb0' : '#ffd36b'); });
  });
  const DF = DIFFS[diffSel]; const dcol = ['#7affb0', '#ffd36b', '#ff5a4a'][diffSel];
  g.fillStyle = 'rgba(20,8,14,0.75)'; g.fillRect(VW / 2 - 300, 480, 600, 18);
  text('DIFFICULTY  < ' + DF.name + ' >', VW / 2 - 110, 494, 9, dcol); text(DF.note, VW / 2 + 90, 494, 6, '#d8c0a0', 'left');
  if (need === 2 && sel.length < 2) text('2P: PRESS FIRE ON ANOTHER PAD OR KEYBOARD (Z OR NUM 1)', VW / 2, VH - 24, 8, Math.floor(t * 2) % 2 ? '#ffd36b' : '#c9a080');
  else text('LEFT / RIGHT: HUNTER   UP / DOWN: DIFFICULTY   FIRE: CONFIRM   JUMP: BACK', VW / 2, VH - 24, 8, '#c9a080');
}
function startGame(stage = stageSel) {
  reach(stage);
  const ids = sel.map((s) => IDS[s.cur]);
  if (cpuMode && ids.length === 1) ids.push(ids[0] === 'deuce' ? 'mars' : 'deuce');
  game = new Game(ids, diffSel, stage); contLeft = DIFFS[diffSel].conts;
  game.heroes.forEach((h, i) => { h.devId = sel[i] ? sel[i].dev : 'cpu'; });
  game.god = testStage;
  if (testStage) for (const h of game.heroes) h.pips = 3;
  paused = false; contT = 0; overT = 0; bossMusic = false; scene = 'game';
  sfx.music(STAGE.music);
  const lbl = document.getElementById('movelbl'); if (lbl) lbl.textContent = game.heroes[0].def.moveName;
  (window as any).__dms.game = game;
}
// on to the next town: the same hunters, keeping their bounty money, lives, kills and specials
function nextStage(old: Game) {
  const ids = old.heroes.map((h) => h.id);
  const gm = new Game(ids, old.x.diff, old.stage + 1);
  reach(old.stage + 1);
  gm.heroes.forEach((h, i) => { const o = old.heroes[i]; h.devId = o.devId; h.score = o.score; h.lives = Math.max(1, o.lives); h.kills = o.kills; h.pips = o.pips; h.out = false; });
  gm.god = old.god; game = gm; paused = false; contT = 0; overT = 0; bossMusic = false; scene = 'game';
  sfx.music(STAGE.music);
  (window as any).__dms.game = gm;
}
function skipToBoss(gm: Game) {
  gm.sal.abort(); gm.sal.done = true;
  gm.foes = gm.foes.filter((f) => isBoss(f)); gm.pending = []; gm.waveI = WAVES.length; gm.lockWave = -1; gm.bullets = [];
  gm.camX = BOSS_X; for (const h of gm.heroes) { h.x = BOSS_X + 120 + h.idx * 60; h.y = GROUND; h.vy = 0; h.onGround = true; h.plat = null; h.swing = null; h.state = 'normal'; }
}
const pauseItems = () => ['RESUME', 'GOD MODE: ' + (game?.god ? 'ON' : 'OFF'), 'SKIP TO THE BOSS', 'SPAWN: ' + SPAWN_KINDS[spawnK].toUpperCase(), TOUCH_LBL(), 'CONTROLS', 'QUIT TO TITLE', ...(ARCADE ? ['BACK TO ARCADE'] : [])];
function pauseDo(i: number) {
  const gm = game!; sfx.chime('menuOk');
  if (i === 0) paused = false;
  if (i === 1) gm.god = !gm.god;
  if (i === 2) { skipToBoss(gm); paused = false; }
  if (i === 3) { gm.spawn([SPAWN_KINDS[spawnK], 'R', 0, 0], -1); paused = false; }
  if (i === 4) chooseDpad(!touchPref.dpad);
  if (i === 5) openControls('game');
  if (i === 6) { scene = 'title'; game = null; sfx.music('title'); }
  if (i === 7) goToArcade();
}
function updateGame(devs: Device[], dt: number) {
  const gm = game!;
  const byId = new Map(devs.map((d) => [d.id, d]));
  if (paused) {
    const items = pauseItems();
    const nav = takeNav(); // Enter picks the highlighted item (it is also a pause key, which would just resume)
    if (nav.includes('Enter') || nav.includes('NumpadEnter')) { pauseDo(pauseSel); return; }
    for (const d of devs) {
      if (d.pad.upP) { pauseSel = (pauseSel + items.length - 1) % items.length; sfx.chime('menuMove'); }
      if (d.pad.downP) { pauseSel = (pauseSel + 1) % items.length; sfx.chime('menuMove'); }
      if (pauseSel === 4 && (d.pad.leftP || d.pad.rightP)) toggleDpad();
      if (pauseSel === 3 && (d.pad.leftP || d.pad.rightP)) { spawnK = (spawnK + (d.pad.rightP ? 1 : SPAWN_KINDS.length - 1)) % SPAWN_KINDS.length; sfx.chime('menuMove'); }
      if (d.pad.startP) { paused = false; sfx.chime('menuOk'); return; }
      if (d.pad.fireP || d.pad.jumpP) { pauseDo(pauseSel); return; }
    }
    if (tap) { const i = Math.round((tap.y - 206) / 32); tap = null; if (i >= 0 && i < items.length) { pauseSel = i; pauseDo(i); } }
    return;
  }
  tap = null;
  // pads -> heroes; pause; individual continues
  for (const h of gm.heroes) {
    if (h.devId === 'cpu') { h.pad = cpuPad(gm, h, dt); continue; }
    const d = byId.get(h.devId); h.pad = d ? d.pad : blankPad();
    if (d?.pad.startP) {
      if (h.out && !gm.over && contLeft > 0) { contLeft--; h.out = false; h.lives = 3; h.alive = false; h.respawnT = 0.1; h.score = Math.floor(h.score / 2); sfx.coinIn(); continue; }
      if (!gm.over) { paused = true; pauseSel = 0; sfx.chime('menuOk'); return; }
    }
  }
  // a second player can take over from the CPU partner by pressing start
  const cpuH = gm.heroes.find((h) => h.devId === 'cpu');
  if (cpuH && !gm.over) {
    const used = new Set(gm.heroes.map((h) => h.devId));
    const j = devs.find((d) => !used.has(d.id) && !d.id.startsWith('bot') && d.pad.startP && !(d.id === 'kbA' && used.has('kbB')));
    if (j) { cpuH.devId = j.id; sfx.coinIn(); gm.msg('PLAYER 2 TAKES OVER!', cpuH.x, 200, cpuH.def.col, 1.6); }
  }
  // drop-in second player
  if (gm.heroes.length < 2 && !gm.over && !gm.cleared) {
    const used = new Set(gm.heroes.map((h) => h.devId));
    const j = devs.find((d) => !used.has(d.id) && (d.pad.startP || (d.id.startsWith('gp') && d.pad.fireP)) && !(d.id === 'kbA' && used.has('kbB')) );
    if (j) { const other = gm.heroes[0].id === 'deuce' ? 'mars' : 'deuce'; const h = gm.addHero(other); h.devId = j.id; if (gm.god) h.pips = 3; sfx.coinIn(); gm.msg(h.def.name + ' JOINS!', h.x, 200, h.def.col, 1.6); }
  }
  // game over: continue countdown
  if (gm.over) {
    if (contT <= 0 && overT === 0) { if (contLeft > 0) contT = 9.99; else { overT = 0.001; sfx.stopMusic(); } }
    if (contT > 0) {
      const prev = Math.ceil(contT); contT -= dt; if (Math.ceil(contT) !== prev && contT > 0) sfx.chime('menuMove');
      const d = devs.find((d) => gm.heroes.some((h) => h.devId === d.id) && (d.pad.startP || d.pad.fireP));
      if (d) { contLeft--; for (const h of gm.heroes) { h.out = false; h.lives = 3; h.alive = false; h.respawnT = 0.2; h.score = Math.floor(h.score / 2); } gm.over = false; gm.overT = 0; contT = 0; sfx.coinIn(); }
      else if (contT <= 0) { overT = 0.001; sfx.stopMusic(); }
    } else { overT += dt; if (overT > 4 || (overT > 1 && devs.some((d) => d.pad.fireP || d.pad.startP))) { scene = 'title'; game = null; overT = 0; contT = 0; sfx.music('title'); return; } }
  }
  gm.update(dt);
  if (gm.boss && !bossMusic && (!gm.bf || gm.bf.musicOn)) { bossMusic = true; sfx.music('boss'); }
  if (gm.cleared && gm.clearT > (gm.bf ? 2.4 : 3)) { startBonus(gm); }
}
function drawPause() {
  g.fillStyle = 'rgba(14,6,12,0.72)'; g.fillRect(0, 0, VW, VH);
  text('PAUSED', VW / 2, 160, 22, '#ffd36b');
  pauseItems().forEach((s, i) => { const y = 206 + i * 32; const on = i === pauseSel; if (on) text('>', VW / 2 - 170, y, 12, '#ffd36b'); text(s, VW / 2, y, 12, on ? '#ffd36b' : '#d8c0a0'); });
  text('LEFT / RIGHT CHANGES WHAT TO SPAWN', VW / 2, 412, 8, '#7a6050');
}
function drawContinue(gm: Game) {
  g.fillStyle = 'rgba(14,6,12,0.6)'; g.fillRect(0, 0, VW, VH);
  if (contT > 0) { text(contLeft > 50 ? 'FREE PLAY' : 'CONTINUES LEFT: ' + contLeft, VW / 2, 390, 10, '#d8c0a0'); text('CONTINUE?', VW / 2, 220, 26, '#ffd36b'); text(String(Math.max(0, Math.ceil(contT) - 1)), VW / 2, 300, 48, '#ff5a4a'); text('PRESS FIRE', VW / 2, 350, 10, Math.floor(t * 3) % 2 ? '#fff' : '#a08070'); }
  else { text('GAME OVER', VW / 2, 260, 30, '#ff5a4a'); text(STAGE.lost, VW / 2, 300, 9, '#d8c0a0'); }
  void gm;
}
// ---------------------------------------------------------------- bonus round: bottles on the fence
interface Target { x: number; y: number; vx: number; vy: number; kind: 'bottle' | 'toss' | 'wanted' | 'lady'; t: number; life: number; col: string; dead: boolean; up: number }
interface Aim { h: Hero; x: number; y: number; cd: number; flash: number; hits: number; shots: number; aiT: number }
const BONUS_T = 20;
let bonus: { t: number; targets: Target[]; aims: Aim[]; next: number; toss: number; cut: number; bits: { x: number; y: number; vx: number; vy: number; life: number; col: string; r: number }[]; msgs: { x: number; y: number; s: string; col: string; t: number }[]; end: number; total: number; hit: number } | null = null;
const FENCE_Y = 352;
function startBonus(gm: Game) {
  scene = 'bonus'; sfx.music('title');
  bonus = { t: -2.2, targets: [], aims: gm.heroes.filter((h) => !h.out).map((h, i) => ({ h, x: VW / 2 + (i ? 120 : -120), y: 260, cd: 0, flash: 0, hits: 0, shots: 0, aiT: 0.8 })), next: 0, toss: 2.5, cut: 4.5, bits: [], msgs: [], end: 0, total: 0, hit: 0 };
  if (!bonus.aims.length) bonus.aims = gm.heroes.map((h) => ({ h, x: VW / 2, y: 260, cd: 0, flash: 0, hits: 0, shots: 0, aiT: 0.8 }));
}
function bonusTarget(kind: Target['kind']) {
  const B = bonus!; const cols = ['#4aa05a', '#8a5a2a', '#5a8ac0', '#c0a040'];
  if (kind === 'toss') { const left = Math.random() < 0.5; B.targets.push({ x: left ? -20 : VW + 20, y: 430, vx: (left ? 1 : -1) * (260 + Math.random() * 160), vy: -760 - Math.random() * 160, kind, t: 0, life: 4, col: cols[Math.floor(Math.random() * 4)], dead: false, up: 1 }); B.total++; return; }
  // a free slot on the fence
  let x = 0; for (let k = 0; k < 12; k++) { x = 110 + Math.random() * (VW - 220); if (!B.targets.some((o) => !o.dead && Math.abs(o.x - x) < 70 && o.kind !== 'toss')) break; }
  const cut = kind === 'wanted' || kind === 'lady';
  B.targets.push({ x, y: cut ? FENCE_Y + 6 : FENCE_Y - 4, vx: 0, vy: 0, kind, t: 0, life: cut ? 1.6 : 1.8 + Math.random() * 1.2, col: cols[Math.floor(Math.random() * 4)], dead: false, up: 0 });
  if (kind !== 'lady') B.total++;
}
function bonusShoot(a: Aim) {
  const B = bonus!; a.cd = 0.16; a.flash = 0.08; B.bits.push({ x: a.x, y: a.y, vx: 0, vy: 0, life: 0.12, col: '#fff2b0', r: 6 }); a.shots++; sfx.pistol(); game!.x.stats.shots++;
  for (let i = B.targets.length - 1; i >= 0; i--) {
    const T = B.targets[i]; if (T.dead || T.up < 0.5) continue;
    const cut = T.kind === 'wanted' || T.kind === 'lady';
    const hx = cut ? 30 : 18, top = cut ? T.y - 92 * T.up : T.y - 64, bot = cut ? T.y - 10 : T.y;
    if (a.x > T.x - hx && a.x < T.x + hx && a.y > top && a.y < bot) {
      T.dead = true; const h = a.h;
      if (T.kind === 'lady') { h.score = Math.max(0, h.score - 300); B.msgs.push({ x: T.x, y: T.y - 110, s: 'NOT HER! -$300', col: '#ff6a6a', t: 1.2 }); sfx.hurt('x'); return; }
      const val = T.kind === 'toss' ? 300 : T.kind === 'wanted' ? 500 : 100; h.score += val; a.hits++; B.hit++; game!.x.stats.hits++; game!.x.stats.bonus++;
      B.msgs.push({ x: T.x, y: T.y - 60, s: '$' + val, col: T.kind === 'bottle' ? '#ffe08a' : '#ffd36b', t: 0.9 });
      if (cut) { sfx.wood(true); for (let k = 0; k < 8; k++) B.bits.push({ x: T.x + (Math.random() - 0.5) * 40, y: T.y - 50, vx: (Math.random() - 0.5) * 300, vy: -200 - Math.random() * 200, life: 0.8, col: '#c9a070', r: 4 }); }
      else { sfx.glass(); for (let k = 0; k < 10; k++) B.bits.push({ x: T.x, y: T.y - 22, vx: (Math.random() - 0.5) * 360, vy: -120 - Math.random() * 260, life: 0.7, col: T.col, r: 2 + Math.random() * 3 }); }
      return;
    }
  }
}
function updateBonus(devs: Device[], dt: number) {
  const B = bonus!, gm = game!; B.t += dt;
  const byId = new Map(devs.map((d) => [d.id, d]));
  const live = B.t > 0 && B.t < BONUS_T;
  for (const a of B.aims) {
    a.cd -= dt; a.flash -= dt;
    if (a.h.devId === 'cpu') {
      // the partner picks off whatever is up, not always cleanly
      const tg = B.targets.find((T) => !T.dead && T.up > 0.8 && T.kind !== 'lady');
      if (tg) { a.x += (tg.x - a.x) * Math.min(1, dt * 7); a.y += (tg.y - 24 - a.y) * Math.min(1, dt * 7); }
      a.aiT -= dt; if (live && a.aiT <= 0 && tg && Math.hypot(tg.x - a.x, tg.y - 24 - a.y) < 30) { a.aiT = 0.45 + Math.random() * 0.4; if (Math.random() < 0.25) a.x += 30; bonusShoot(a); }
      continue;
    }
    const d = byId.get(a.h.devId); if (!d) continue; const p = d.pad;
    a.x = Math.max(20, Math.min(VW - 20, a.x + p.x * 640 * dt)); a.y = Math.max(80, Math.min(VH - 40, a.y + p.y * 640 * dt));
    if (live && p.fireP && a.cd <= 0) bonusShoot(a);
  }
  if (tap) { const a = B.aims.find((q) => q.h.devId !== 'cpu'); if (a && live) { a.x = tap.x; a.y = tap.y; bonusShoot(a); } tap = null; }
  if (live) {
    B.next -= dt; if (B.next <= 0) { bonusTarget('bottle'); B.next = 0.55 + Math.random() * 0.45 - Math.min(0.25, B.t * 0.012); }
    B.toss -= dt; if (B.toss <= 0) { bonusTarget('toss'); B.toss = 2.2 + Math.random() * 1.4; }
    B.cut -= dt; if (B.cut <= 0) { bonusTarget(Math.random() < 0.3 ? 'lady' : 'wanted'); B.cut = 3 + Math.random() * 2; }
  }
  for (const T of B.targets) {
    T.t += dt;
    if (T.kind === 'toss') { T.vy += 1100 * dt; T.x += T.vx * dt; T.y += T.vy * dt; if (T.y > VH + 40) T.dead = true; }
    else { T.up = T.t < T.life ? Math.min(1, T.up + dt * 6) : Math.max(0, T.up - dt * 6); if (T.t > T.life + 0.3) T.dead = true; }
  }
  B.targets = B.targets.filter((T) => !T.dead || false);
  for (const b of B.bits) { b.vy += 1200 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; }
  B.bits = B.bits.filter((b) => b.life > 0);
  for (const m of B.msgs) { m.t -= dt; m.y -= dt * 40; } B.msgs = B.msgs.filter((m) => m.t > 0);
  if (B.t >= BONUS_T && !B.end) { B.end = 0.001; B.targets = []; sfx.fanfare(); if (B.hit >= B.total && B.total) for (const a of B.aims) a.h.score += 2000; }
  if (B.end) { B.end += dt; if (B.end > 2.6 || (B.end > 1 && devs.some((d) => d.pad.startP))) { scene = 'clear'; clearT = 0; gradeStamp = false; sfx.stopMusic(); sfx.fanfare(); } }
  void gm;
}
function drawBonus(gm: Game) {
  const B = bonus!;
  drawSky(t * 20);
  const gr = g.createLinearGradient(0, GROUND - 40, 0, VH); gr.addColorStop(0, '#c98a4c'); gr.addColorStop(1, '#5e3020'); g.fillStyle = gr; g.fillRect(0, GROUND - 40, VW, VH);
  // the fence
  const PX = ART.atlas.pax, fen = PX && PX.frames[7];
  // painted cut-outs go behind the fence so they rise from behind the rail
  if (PX && PX.frames[9]) for (const T of B.targets) {
    if (T.kind !== 'wanted' && T.kind !== 'lady') continue; const hh = 92 * T.up; if (hh < 2) continue;
    const i = T.kind === 'lady' ? 9 : 8, f = PX.frames[i], s = 104 / f[3]; g.save(); g.beginPath(); g.rect(T.x - 60, T.y - 120, 120, 120); g.clip(); drawFrame(g, PX, i, T.x, T.y - hh + f[3] * s, false, s); g.restore();
  }
  if (fen) { const s = 2.05, sx = fen[0] + 5, sw = 126; for (let x = -30; x < VW; x += sw * s) g.drawImage(PX.img as CanvasImageSource, sx, fen[1], sw + 12, fen[3], x, FENCE_Y - 14 * s, (sw + 12) * s, fen[3] * s); }
  if (!fen) {
  g.fillStyle = '#3a2016'; for (let x = 40; x < VW; x += 120) g.fillRect(x - 7, FENCE_Y - 10, 14, 150);
  g.fillStyle = '#7a4424'; g.fillRect(0, FENCE_Y, VW, 14); g.fillRect(0, FENCE_Y + 50, VW, 12); g.fillStyle = '#a8683a'; g.fillRect(0, FENCE_Y, VW, 4); g.fillRect(0, FENCE_Y + 50, VW, 3);
  }
  for (const T of B.targets) {
    if (T.kind === 'wanted' || T.kind === 'lady') {
      // painted wooden cut-outs pop up from behind the fence
      if (PX && PX.frames[9]) continue;
      const hh = 92 * T.up; if (hh < 2) continue; g.save(); g.beginPath(); g.rect(T.x - 40, T.y - 100, 80, 100); g.clip();
      const top = T.y - hh;
      g.fillStyle = '#1a0d14'; g.fillRect(T.x - 28, top, 56, 92); g.fillStyle = T.kind === 'lady' ? '#e8a0b8' : '#5a5a6a'; g.fillRect(T.x - 25, top + 26, 50, 66);
      g.fillStyle = '#f0c8a0'; g.beginPath(); g.arc(T.x, top + 22, 14, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#1a0d14'; g.lineWidth = 2; g.stroke();
      if (T.kind === 'lady') { g.fillStyle = '#f0e0a0'; g.fillRect(T.x - 16, top + 2, 32, 10); g.fillStyle = '#e86a9a'; g.fillRect(T.x - 22, top + 6, 44, 4); text('NO!', T.x, top + 70, 9, '#fff', 'center', '#a02040'); }
      else { g.fillStyle = '#1a0d14'; g.fillRect(T.x - 22, top + 2, 44, 6); g.fillRect(T.x - 13, top - 10, 26, 12); g.fillStyle = '#c0182a'; g.fillRect(T.x - 14, top + 24, 28, 8); text('$', T.x, top + 70, 12, '#ffd36b'); }
      g.restore(); continue;
    }
    if (T.kind === 'bottle' && T.up < 1) { g.save(); g.beginPath(); g.rect(T.x - 26, T.y - 70, 52, 70); g.clip(); }
    const y = T.kind === 'bottle' ? T.y + (1 - T.up) * 66 : T.y;
    const PA = ART.atlas.props;
    if (PA) { const i = T.col === '#4aa05a' ? PROP.green : T.col === '#5a8ac0' ? PROP.blue : PROP.brown; const bs = 0.9, hh = propH(PA, i) * bs; drawProp(g, PA, i, T.x, y - hh / 2, bs, T.kind === 'toss' ? T.t * 8 : 0); if (T.kind === 'bottle' && T.up < 1) g.restore(); continue; }
    g.save(); g.translate(T.x, y); g.scale(1.35, 1.35); if (T.kind === 'toss') g.rotate(T.t * 8);
    g.fillStyle = '#1a0d14'; g.fillRect(-11, -36, 22, 36); g.fillRect(-5, -48, 10, 14);
    g.fillStyle = T.col; g.fillRect(-9, -34, 18, 32); g.fillRect(-3, -46, 6, 12);
    g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(-6, -30, 3, 22); g.fillStyle = '#e8d2a0'; g.fillRect(-9, -22, 18, 9);
    g.restore(); if (T.kind === 'bottle' && T.up < 1) g.restore();
  }
  for (const b of B.bits) { g.globalAlpha = Math.min(1, b.life * 2); g.fillStyle = b.col; g.fillRect(b.x - b.r / 2, b.y - b.r / 2, b.r, b.r); g.globalAlpha = 1; }
  for (const m of B.msgs) { g.globalAlpha = Math.min(1, m.t * 3); text(m.s, m.x, m.y, 10, m.col); g.globalAlpha = 1; }
  // crosshairs, one per hunter in their colour
  for (const a of B.aims) {
    const c = a.h.def.col; g.strokeStyle = '#1a0d14'; g.lineWidth = 5; g.beginPath(); g.arc(a.x, a.y, 16, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = c; g.lineWidth = 2.5; g.beginPath(); g.arc(a.x, a.y, 16, 0, Math.PI * 2); g.moveTo(a.x - 24, a.y); g.lineTo(a.x - 8, a.y); g.moveTo(a.x + 8, a.y); g.lineTo(a.x + 24, a.y); g.moveTo(a.x, a.y - 24); g.lineTo(a.x, a.y - 8); g.moveTo(a.x, a.y + 8); g.lineTo(a.x, a.y + 24); g.stroke();
    if (a.flash > 0) { g.fillStyle = '#ffd36b'; star(a.x, a.y, 9, t * 20); g.fill(); }
    text(a.h.devId === 'cpu' ? 'CPU' : (a.h.idx + 1) + 'P', a.x + 22, a.y - 20, 7, c, 'left');
  }
  g.fillStyle = 'rgba(20,8,14,0.72)'; g.fillRect(0, 0, VW, 54); g.fillStyle = '#e8b04a'; g.fillRect(0, 54, VW, 2);
  text('BONUS: TARGET PRACTICE', VW / 2, 24, 12, '#ffd36b'); text('BOTTLES $100   THROWN $300   OUTLAW $500   NOT THE LADY!', VW / 2, 44, 7, '#d8c0a0');
  B.aims.forEach((a, i) => { const right = i === 1; text(a.h.def.name + '  ' + a.hits, right ? VW - 16 : 16, 32, 9, a.h.def.col, right ? 'right' : 'left'); });
  const left = Math.max(0, Math.ceil(BONUS_T - Math.max(0, B.t)));
  if (B.t < 0) { text('SHOOT THE BOTTLES!', VW / 2, 220, 22, '#ffd36b'); text(String(Math.ceil(-B.t)), VW / 2, 280, 34, '#ff5a4a'); }
  else if (!B.end) text(String(left), VW / 2, 100, 26, left <= 5 ? '#ff5a4a' : '#fff');
  else { text(B.hit >= B.total && B.total ? 'PERFECT! +$2,000' : 'TIME!', VW / 2, 220, 24, '#ffd36b'); text(B.hit + ' OF ' + B.total + ' TARGETS', VW / 2, 260, 12, '#fff'); }
  void gm;
}
// ---------------------------------------------------------------- the end-of-stage grade
function gradeOf(gm: Game) {
  const S = gm.x.stats; const acc = S.shots ? S.hits / S.shots : 0; const used = DIFFS[gm.x.diff].conts - contLeft;
  const parts: [string, string, number][] = [
    ['ACCURACY', Math.round(acc * 100) + '%', acc >= 0.55 ? 25 : acc >= 0.4 ? 19 : acc >= 0.25 ? 12 : 5],
    ['HITS TAKEN', String(S.taken), S.taken <= 2 ? 25 : S.taken <= 5 ? 18 : S.taken <= 9 ? 10 : 3],
    ['TIME', Math.floor(gm.time / 60) + ':' + String(Math.floor(gm.time) % 60).padStart(2, '0'), gm.time < 420 ? 15 : gm.time < 540 ? 10 : 5],
    ['TOWNSFOLK HURT', String(S.folk), S.folk === 0 ? 10 : S.folk === 1 ? 5 : 0],
    ['BOUNTIES', S.bounties + ' / 3', S.bounties * 5],
    ['BONUS ROUND', String(S.bonus), Math.min(10, Math.round(S.bonus / 3))],
  ];
  let pts = parts.reduce((a, p) => a + p[2], 0) - Math.max(0, used) * 10 + (gm.x.diff === 2 ? 8 : gm.x.diff === 0 ? -8 : 0);
  pts = Math.max(0, pts);
  const L = pts >= 85 ? 'S' : pts >= 70 ? 'A' : pts >= 50 ? 'B' : 'C';
  return { parts, pts, L, used };
}
function updateClear(devs: Device[], dt: number) {
  clearT += dt;
  if (clearT > 2.5 && (tap || devs.some((d) => d.pad.fireP || d.pad.startP))) {
    tap = null; sfx.chime('menuOk');
    const gm = game!;
    if (gm.stage < STAGES.length) nextStage(gm); else { endScores = gm.heroes.map((h) => [h.def.name, h.score]); scene = 'ending'; endT = 0; endStamps = 0; sfx.music('title'); }
  }
}
function drawClear(gm: Game) {
  drawGame(gm);
  g.fillStyle = 'rgba(14,6,12,0.75)'; g.fillRect(0, 0, VW, VH);
  text('STAGE CLEAR', VW / 2, 92, 28, '#ffd36b');
  text(STAGE.freed, VW / 2, 124, 10, '#d8c0a0');
  const hs = gm.heroes;
  hs.forEach((h, i) => {
    const cx = hs.length > 1 ? (i ? 470 : 190) : 330;
    face(h.id, cx - 40, 150, 80);
    text(h.def.name, cx, 260, 14, h.def.col);
    const bonus = Math.max(0, 3000 - Math.floor(gm.time) * 10); const lives = Math.max(0, h.lives) * 500;
    const rows: [string, string][] = [['OUTLAWS', String(h.kills)], ['BOUNTY', money(h.score)], ['TIME BONUS', money(bonus)], ['LIVES LEFT', money(lives)]];
    rows.forEach((r, k) => { if (clearT < 0.6 + k * 0.4) return; text(r[0], cx - 125, 296 + k * 28, 9, '#e8b04a', 'left'); text(r[1], cx + 125, 296 + k * 28, 9, '#fff', 'right'); });
    if (clearT > 2.3) text('TOTAL ' + money(h.score + bonus + lives), cx, 430, 13, '#ffd36b');
  });
  // the grade
  const G = gradeOf(gm); const gx = 790;
  g.fillStyle = 'rgba(40,16,24,0.85)'; g.fillRect(gx - 150, 140, 300, 330); g.strokeStyle = '#e8b04a'; g.lineWidth = 2; g.strokeRect(gx - 150, 140, 300, 330);
  text('GRADE  (' + DIFFS[gm.x.diff].name + ')', gx, 164, 9, '#e8b04a');
  G.parts.forEach((p, k) => { if (clearT < 0.8 + k * 0.25) return; const y = 192 + k * 24; text(p[0], gx - 134, y, 7, '#d8c0a0', 'left'); text(p[1], gx + 60, y, 7, '#fff', 'right'); text('+' + p[2], gx + 134, y, 7, '#7affb0', 'right'); });
  if (clearT > 2.4 && G.used > 0) text('CONTINUES USED  -' + G.used * 10, gx, 346, 7, '#ff8a6a');
  if (clearT > 2.6) {
    const k = Math.min(1, (clearT - 2.6) * 4); const sz = 64 + (1 - k) * 60; const col = G.L === 'S' ? '#ffd36b' : G.L === 'A' ? '#7affb0' : G.L === 'B' ? '#7ad6ff' : '#d8c0a0';
    g.globalAlpha = k; text(G.L, gx, 440, sz, col); g.globalAlpha = 1;
    if (!gradeStamp) { gradeStamp = true; sfx.stamp(); }
  }
  if (clearT > 2.5) text(gm.stage < STAGES.length ? 'PRESS FIRE FOR ' + STAGES[gm.stage].name + ': ' + STAGES[gm.stage].sub : 'THE TERRITORY IS FREE! PRESS FIRE', VW / 2, VH - 30, 9, Math.floor(t * 2) % 2 ? '#ffd36b' : '#a08070');
}

// ---------------------------------------------------------------- the end of the run (after the last stage)
// The five wanted posters get their BROUGHT IN stamps one by one, then the epilogue and the credits roll.
const POSTERS: [string, number[], string, string][] = [
  ['boss', [0], '"GENTLEMAN" GIDEON VANCE', '$5,000'], ['sisters', [0, 8], 'THE ASHFORD SISTERS', '$8,000'], ['calavera', [0], 'SENORA CALAVERA', '$10,000'],
  ['ezekiel', [0], 'BROTHER EZEKIEL COLE', '$15,000'], ['thorne', [0], 'COLONEL AUGUSTUS THORNE', '$50,000'],
];
const EPILOGUE = [
  'THE IRON ARM FELL SILENT AT DAWN.',
  'WITH THE IRONHAND CARTEL BROKEN, THE TRAINS RUN FOR THE TOWNS AGAIN,',
  'NOT FOR THE COLONEL\'S POCKET.',
  'DEUCE PAID OFF HIS TAB AT THE VELVET SPUR. MARS BOUGHT A BETTER HAT.',
  'NOBODY IN THE HALCYON TERRITORY HAS SEEN THEM SINCE.',
  'BUT THERE\'S ALWAYS ANOTHER BOUNTY.',
];
const CREDITS: [string, string][] = [
  ['DEAD MAN\'S SWING', ''], ['', ''], ['A GAME BY', 'PHILIP'], ['', ''], ['CHARACTER AND WORLD ART', 'PAINTED WITH CHATGPT'], ['CODE, MUSIC AND SOUND', 'BUILT WITH CLAUDE'],
  ['VOICES', 'HIGGSFIELD'], ['', ''], ['STARRING', ''], ['JONAH "DEUCE" CALLOWAY', 'TWIN NICKEL REVOLVERS'], ['MARISOL "MARS" VEGA', 'LEVER-ACTION RIFLE'], ['', ''],
  ['THE MOST WANTED', ''], ['GIDEON VANCE', 'COLDWATER GULCH'], ['RUBY AND GARNET ASHFORD', 'BLACKPOWDER RIDGE'], ['SENORA CALAVERA', 'MISSION DEL ROSARIO'],
  ['BROTHER EZEKIEL COLE', 'SALVATION CROSSING'], ['COLONEL AUGUSTUS THORNE', 'IRONHAND RAILHEAD'], ['', ''], ['THANKS FOR PLAYING', ''],
];
let endStamps = 0;
const END_POST = 1.2 + POSTERS.length * 0.9 + 1.5, END_EPI = END_POST + EPILOGUE.length * 1.6 + 2, END_ROLL = END_EPI + (VH + 40 + CREDITS.length * 44) / 42 + 4.5; // THE END comes up once the roll has cleared the screen
function updateEnding(devs: Device[], dt: number) {
  endT += dt;
  const press = tap || devs.some((d) => d.pad.fireP || d.pad.startP); tap = null;
  if (!press || endT < 2) return;
  // fire skips ahead a section; after the credits it goes back to the title
  if (endT < END_POST) endT = END_POST; else if (endT < END_EPI) endT = END_EPI; else if (endT < END_ROLL - 2) endT = END_ROLL - 2;
  else { scene = 'title'; game = null; sfx.chime('menuOk'); sfx.music('title'); }
}
function drawEnding() {
  drawSky(endT * 30);
  g.fillStyle = 'rgba(14,6,12,0.55)'; g.fillRect(0, 0, VW, VH);
  if (endT < END_POST) {
    text('THE MOST WANTED', VW / 2, 70, 22, '#ffd36b');
    POSTERS.forEach(([at, frs, name, reward], i) => {
      const cx = 110 + i * 185, top = 120; const A = ART.atlas[at];
      g.fillStyle = '#e8d2a0'; g.fillRect(cx - 80, top, 160, 250); g.strokeStyle = '#5a3a20'; g.lineWidth = 3; g.strokeRect(cx - 80, top, 160, 250);
      text('WANTED', cx, top + 24, 12, '#5a1a10', 'center', '');
      if (A) frs.forEach((fr, k) => { const f = A.frames[fr]; const s = Math.min(1, 150 / f[3]); drawFrame(g, A, fr, cx + (frs.length > 1 ? (k ? 26 : -26) : 0), top + 190, at === 'boss', s); });
      g.fillStyle = '#5a1a10'; text(name.length > 16 ? name.split(' ').slice(-2).join(' ') : name, cx, top + 214, 6, '#3a1a10', 'center', '');
      text(reward, cx, top + 236, 9, '#5a1a10', 'center', '');
      const st = endT - (1.2 + i * 0.9);
      if (st > 0) {
        const k = Math.min(1, st * 5); const sz = 1 + (1 - k) * 1.5;
        if (endStamps <= i) { endStamps = i + 1; sfx.stamp(); }
        g.save(); g.translate(cx, top + 130); g.rotate(-0.25); g.scale(sz, sz); g.globalAlpha = k;
        g.strokeStyle = '#c0182a'; g.lineWidth = 4; g.strokeRect(-70, -22, 140, 44); text('BROUGHT IN', 0, 8, 12, '#c0182a', 'center', ''); g.restore(); g.globalAlpha = 1;
      }
    });
    return;
  }
  if (endT < END_EPI) {
    text('THE HALCYON TERRITORY IS FREE', VW / 2, 110, 20, '#ffd36b');
    EPILOGUE.forEach((line, i) => { const a = Math.min(1, (endT - END_POST - i * 1.6) / 0.8); if (a <= 0) return; g.globalAlpha = a; text(line, VW / 2, 190 + i * 36, 10, '#f0e0c8'); g.globalAlpha = 1; });
    endScores.forEach(([n, sc], i) => text(n + '   ' + money(sc), VW / 2 + (endScores.length > 1 ? (i ? 200 : -200) : 0), 450, 12, '#7affb0'));
    return;
  }
  // the credits roll up the screen
  const y0 = VH + 20 - (endT - END_EPI) * 42;
  CREDITS.forEach(([a, b], i) => {
    const y = y0 + i * 44; if (y < -20 || y > VH + 20) return;
    if (!b) text(a, VW / 2, y, i === 0 ? 24 : 13, i === 0 ? '#ffd36b' : '#e8b04a');
    else { text(a, VW / 2 - 20, y, 10, '#d8c0a0', 'right'); text(b, VW / 2 + 20, y, 10, '#fff', 'left'); }
  });
  if (endT > END_ROLL - 4) { const a = Math.min(1, (endT - (END_ROLL - 4)) / 1.5); g.globalAlpha = a; text('THE END', VW / 2, VH / 2, 34, '#ffd36b'); g.globalAlpha = 1; }
  if (endT > END_ROLL - 2) text('PRESS FIRE', VW / 2, VH - 40, 10, Math.floor(t * 2) % 2 ? '#ffd36b' : '#a08070');
}

// ---------------------------------------------------------------- loop
let last = performance.now(), last0 = last;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
  sfx.musicTick();
  const devs = scene === 'loading' ? [] : pollInput();
  // a controller press also wakes the sound (Edge on the Xbox may only send controller input)
  if (devs.some((d) => d.id.startsWith('gp') && (d.pad.fireP || d.pad.jumpP || d.pad.startP))) sfx.unlock();
  // can't keep up at full resolution (a console or an old PC): drop to 960x540 and let the browser scale it
  if (!lowRes && scene === 'game') { slowT = (now - last0) > 24 ? slowT + dt : Math.max(0, slowT - dt * 0.5); if (slowT > 2.5) { lowRes = true; resize(); } }
  last0 = now;
  touchRoot.classList.toggle('inplay', scene === 'game' && !paused);
  if (scene === 'title') updateTitle(devs);
  else if (scene === 'help') updateHelp(devs);
  else if (scene === 'controls') updateControls(devs, dt);
  else if (scene === 'select') updateSelect(devs, dt);
  else if (scene === 'game' && game) updateGame(devs, dt);
  else if (scene === 'clear' && game) updateClear(devs, dt);
  else if (scene === 'ending') updateEnding(devs, dt);
  else if (scene === 'bonus' && game) updateBonus(devs, dt);
  if (scene !== 'controls') takeNav();
  g.setTransform(K, 0, 0, K, 0, 0); g.imageSmoothingEnabled = true;
  if (scene === 'loading') {
    g.fillStyle = '#120810'; g.fillRect(0, 0, VW, VH);
    text("DEAD MAN'S SWING", VW / 2, VH / 2 - 20, 20, '#ffd36b');
    g.fillStyle = '#3a2028'; g.fillRect(VW / 2 - 160, VH / 2 + 10, 320, 10); g.fillStyle = '#e8b04a'; g.fillRect(VW / 2 - 160, VH / 2 + 10, 320 * loadF, 10);
  } else if (scene === 'title') drawTitle();
  else if (scene === 'help') drawHelp();
  else if (scene === 'controls') drawControls();
  else if (scene === 'select') drawSelect();
  else if (scene === 'game' && game) { drawGame(game); if (paused) drawPause(); else if (game.over) drawContinue(game); }
  else if (scene === 'clear' && game) drawClear(game);
  else if (scene === 'ending') drawEnding();
  else if (scene === 'bonus' && game) drawBonus(game);
  requestAnimationFrame(frame);
}

(window as any).__dms = {
  game: null as Game | null,
  get scene() { return scene; },
  testInput,
  start(ids: ('deuce' | 'mars')[] = ['deuce'], god = false, cpu = false, diff = 1, stage = 1) { diffSel = diff; stageSel = stage; testStage = god; need = ids.length; cpuMode = cpu; sel = ids.map((id, i) => ({ dev: 'bot' + i, cur: IDS.indexOf(id), ok: true })); startGame(); },
  skipToBoss() { if (game) skipToBoss(game); },
  probe: sfx.probe, music: sfx.music, chipReady: sfx.chipReady,
  setScene(s: Scene) { scene = s; },
  bonus(): void { if (game) startBonus(game); }, get bonusState() { return bonus; }, grade() { return game ? gradeOf(game) : null; },
  get contLeft() { return contLeft; },
  bind: BIND, get paused() { return paused; },
};

(async () => {
  requestAnimationFrame(frame);
  try { await Promise.race([document.fonts.load('12px "Press Start 2P"'), new Promise((r) => setTimeout(r, 2500))]); } catch { /* font is optional */ }
  await loadAll((f) => { loadF = f; });
  scene = 'title'; sfx.music('title');
})();
