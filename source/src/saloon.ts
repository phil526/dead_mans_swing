// Stage 2, halfway down the street: the Golden Spur saloon. Three rooms, one screen each, always moving forward:
//   1. the bar (piano player, a card game, the bartender firing a shotgun from behind the counter), up the stairs at the right
//   2. the first-floor gambling hall (a gallery with riflemen, a ladder up to it), up the stairs at the right
//   3. the Ashford sisters' room on the top floor: they're gone, it's a trap, and you break out through the big window
// then you drop back onto the street from the saloon's top window and carry on down the stage.
import { VW, VH } from './defs';
import { ART } from './assets';
import { drawFrame, silhouette } from './sprites';
import { GROUND, STAGE, LEVEL_END } from './level';
import { Foe } from './game';
import type { Game, Hero, Plat, Bld } from './game';
import * as sfx from './audio';

export const SAL_X = 20000, ROOM_GAP = 2000;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// saloonfolk frames
const K = { polish: 0, duck: 1, aim: 2, fire: 3, hit: 4, fall: 5, play1: 6, play2: 7, cower: 8, cards1: 9, cards2: 10, table: 11 };
// room 1 layout (screen x): the counter top, where the bartender stands, the piano and the card table
const COUNTER_Y = 343, BAR_X0 = 220, BAR_X1 = 640, PIANO_X = 772, PIANO_Y = 437, TABLE_X = 470;
const KEEP_S = 1.12, KEEP_FEET = COUNTER_Y + 70; // he stands behind the bar with his waist at the counter

// a saloon spawn: [kind, where, screen x, delay]. where: L / R (walk in from the edge), door (fade in at x), gal (on the
// gallery / balcony at x), floor (gets up from a table at x)
type SSpawn = [string, 'L' | 'R' | 'door' | 'gal' | 'floor', number, number];
interface RoomDef { bg: string; title: string; sub: string; gal?: [number, number, number]; ladder?: [number, number]; waves: SSpawn[][]; enterX: number; exit: string }
const ROOMS: RoomDef[] = [
  {
    bg: 'saloon1', title: 'THE GOLDEN SPUR', sub: 'FIND THE ASHFORD SISTERS', gal: [0, 770, 118], enterX: 120, exit: 'UPSTAIRS! >>',
    waves: [
      [['knife', 'door', 110, 0.4], ['rifle', 'door', 110, 1.3], ['rifle', 'gal', 250, 2.0]],
      [['rifle', 'gal', 560, 0.2], ['bomb', 'R', 0, 1.0], ['knife', 'door', 110, 1.6], ['shield', 'R', 0, 2.4]],
      [['brute', 'R', 0, 0.4], ['rifle', 'gal', 380, 1.2], ['knife', 'door', 110, 2.0], ['lasso', 'R', 0, 2.6]],
    ],
  },
  {
    bg: 'saloon2', title: 'FIRST FLOOR', sub: 'THE GAMBLING HALL', gal: [0, 885, 142], ladder: [668, 142], enterX: 90, exit: 'UPSTAIRS! >>',
    waves: [
      [['rifle', 'gal', 300, 0.6], ['rifle', 'gal', 820, 1.0], ['knife', 'R', 0, 1.4], ['rifle', 'floor', 560, 2.0]],
      [['bomb', 'gal', 520, 0.2], ['shield', 'R', 0, 0.8], ['knife', 'L', 0, 1.6], ['rifle', 'R', 0, 2.2]],
      [['brute', 'R', 0, 0.3], ['rifle', 'gal', 150, 1.0], ['lasso', 'R', 0, 1.8], ['knife', 'R', 0, 2.6], ['bomb', 'gal', 700, 3.2]],
    ],
  },
  {
    bg: 'saloon3', title: 'TOP FLOOR', sub: "THE SISTERS' ROOM", enterX: 90, exit: 'BREAK OUT! >>',
    waves: [
      [['knife', 'L', 0, 0.2], ['knife', 'door', 60, 0.8], ['rifle', 'L', 0, 1.4], ['bomb', 'door', 60, 2.2]],
      [['brute', 'L', 0, 0.3], ['rifle', 'door', 60, 1.0], ['knife', 'L', 0, 1.6], ['shield', 'L', 0, 2.4], ['knife', 'door', 60, 3.0]],
    ],
  },
];
const WIN_X = 900, WIN_Y = 300; // the big window in the sisters' room (screen)

export class Saloon {
  g: Game; active = false; done = false; room = -1; t = 0; phase = 'calm'; wave = 0; pend: { s: SSpawn; t: number }[] = [];
  spur: Bld | null = null; keep: Foe | null = null; cowerT = 0; tableUp = true; fade = 0; trans: { t: number; fn: () => void; did: boolean } | null = null;
  leap: { t: number; from: { h: Hero; x: number; y: number }[]; smashed: boolean } | null = null; broken = false; noteT = 0; quiet = 0;
  constructor(g: Game) {
    this.g = g;
    this.spur = g.stage === 2 ? g.blds.find((b) => b.key === 'spur') || null : null;
    if (!this.spur) { this.done = true; return; }
    // the rooms' walkways and the ladder sit far off down the world, one screen each
    ROOMS.forEach((R, i) => {
      const X = SAL_X + i * ROOM_GAP;
      if (R.gal) g.plats.push({ x0: X + R.gal[0], x1: X + R.gal[1], y: R.gal[2] });
      if (i === 0) g.plats.push({ x0: X + 176, x1: X + 683, y: COUNTER_Y });
      if (R.ladder) g.ladders.push({ x: X + R.ladder[0], y0: R.ladder[1], y1: GROUND, drawn: true });
    });
    // a red powder keg by the roulette wheel, and a barrel to hide behind upstairs
    g.x.kegs.push({ x: SAL_X + ROOM_GAP + 470, y: GROUND - 26, hp: 2, dead: false, hitT: 0 });
    this.addCover(SAL_X + ROOM_GAP + 300, 'barrel');
    this.addCover(SAL_X + 2 * ROOM_GAP + 460, 'crate');
  }
  get X() { return SAL_X + Math.max(0, this.room) * ROOM_GAP; }
  get door() { return this.spur ? this.spur.doors[0] : 0; }
  // the big top-floor window on the front of the saloon (world)
  get spurWin() { const b = this.spur!; return { x: b.x + b.w * 0.68, y: b.y + b.h * 0.36 }; }
  addCover(x: number, kind: 'barrel' | 'crate' | 'table') {
    const g = this.g;
    const at = kind === 'table' ? ART.atlas.saloonfolk : ART.atlas.rider; const frame = kind === 'table' ? K.table : kind === 'barrel' ? 6 : 7;
    const s = kind === 'table' ? 1.25 : 0.7; const f = at?.frames[frame];
    const w = (f ? f[2] : 70) * s * (kind === 'table' ? 0.7 : 0.86), h = (f ? f[3] : 70) * s * (kind === 'table' ? 0.85 : 0.94);
    const plat: Plat = { x0: x - w / 2, x1: x + w / 2, y: GROUND - h };
    g.plats.push(plat);
    g.covers.push({ x, w, h, hp: kind === 'table' ? 5 : kind === 'barrel' ? 4 : 3, max: kind === 'table' ? 5 : kind === 'barrel' ? 4 : 3, frame, s, plat, hitT: 0, at: kind === 'table' ? 'saloonfolk' : undefined });
  }
  // the camera won't go past the saloon doors until you've been inside
  camLimit() { return this.done || !this.spur ? 1e9 : this.door - VW * 0.55; }
  ready() {
    const g = this.g;
    return !this.done && !this.active && !this.trans && !!this.spur && g.waveI >= 7 && g.lockWave < 0 && !g.pending.length && !g.foes.some((f) => !f.dead);
  }

  // ------------------------------------------------------------ update (every frame, before the camera)
  update(dt: number) {
    const g = this.g;
    if (this.trans) {
      const T = this.trans; T.t += g.rdt;
      if (T.t >= 0.4 && !T.did) { T.did = true; T.fn(); }
      this.fade = T.t < 0.4 ? T.t / 0.4 : clamp(1 - (T.t - 0.55) / 0.4, 0, 1);
      if (T.t > 0.95) { this.trans = null; this.fade = 0; }
    }
    if (this.done || !this.spur) return;
    if (!this.active) {
      if (this.ready() && g.heroes.some((h) => h.alive && !h.out && h.x > this.door - 30)) {
        sfx.creak(); this.go(() => this.enterRoom(0));
      }
      return;
    }
    this.t += dt;
    g.camX = this.X;
    this.cowerT = Math.max(0, this.cowerT - dt);
    const R = ROOMS[this.room];
    // the piano player hunches down whenever lead flies close by
    if (this.room === 0 && g.bullets.some((b) => Math.abs(b.x - (this.X + PIANO_X)) < 120 && b.y > 250 && b.y < 450)) this.cowerT = 1.1;
    if (this.phase === 'calm') {
      const shot = g.bullets.some((b) => !b.foe);
      const near = g.heroes.some((h) => h.alive && h.x > this.X + 360);
      if (this.room === 0 ? this.t > 3.2 || shot || near : this.room === 2 ? this.t > 1.2 : this.t > 0.8) this.startFight();
    } else if (this.phase === 'note') {
      if (this.t > this.noteT) { this.phase = 'fight'; this.wave = 0; this.queue(); g.msg("IT'S A TRAP!", this.X + 480, 220, '#ff6a5a', 1.6); sfx.bossWhistle(); }
    } else if (this.phase === 'fight') {
      for (const p of this.pend) { p.t -= dt; if (p.t <= 0) this.spawn(p.s); }
      this.pend = this.pend.filter((p) => p.t > 0);
      const live = g.foes.filter((f) => !f.dead && f.kind !== 'barkeep').length;
      if (!this.pend.length && live <= 1 && this.wave < R.waves.length - 1) { this.wave++; this.queue(); }
      else if (!this.pend.length && this.wave >= R.waves.length - 1 && !g.foes.some((f) => !f.dead)) {
        this.phase = 'clear'; this.quiet = 0; g.msg(R.exit, this.X + VW - 160, 200, '#ffd36b', 2.4); sfx.musicSpeed(1);
      }
    } else if (this.phase === 'clear') {
      this.quiet += dt;
      if (this.quiet > 2.6 && Math.floor(this.quiet / 2.6) !== Math.floor((this.quiet - dt) / 2.6)) g.msg(R.exit, this.X + VW - 160, 200, '#ffd36b', 1.6);
      const lead = g.heroes.filter((h) => h.alive && !h.out);
      if (this.room < 2 && lead.some((h) => h.x > this.X + VW - 60)) { const n = this.room + 1; this.phase = 'go'; this.go(() => this.enterRoom(n)); }
      if (this.room === 2 && lead.some((h) => h.x > this.X + 790)) this.startLeap();
    } else if (this.phase === 'leap') this.updLeap(dt);
  }
  go(fn: () => void) { this.trans = { t: 0, fn, did: false }; }

  enterRoom(i: number) {
    const g = this.g;
    this.active = true; this.room = i; this.t = 0; this.phase = 'calm'; this.wave = 0; this.pend = [];
    g.camX = this.X; g.xMax = 1e9; g.bullets = []; g.pickups = g.pickups.filter((p) => p.x > this.X - 100 && p.x < this.X + VW + 100);
    for (const f of g.foes) if (!f.dead && f.kind !== 'barkeep') f.state = 'gone';
    const R = ROOMS[i];
    g.heroes.forEach((h, k) => {
      h.x = this.X + R.enterX + k * 60; h.y = GROUND; h.vx = 0; h.vy = 0; h.onGround = true; h.plat = null; h.ladder = null; h.swing = null; h.lasso = null;
      if (h.alive && h.state !== 'downed') h.state = 'normal'; h.face = 1; h.inv = Math.max(h.inv, 1);
    });
    g.banner = { text: R.title, sub: R.sub, t: 3.2 };
    if (i === 0) {
      sfx.music('saloon'); sfx.musicSpeed(1);
      // the bartender, quietly polishing a glass
      const f = this.mk('barkeep', this.X + 430, COUNTER_Y + 2); f.fixed = true; f.face = -1; f.state = 'calm'; f.fade = 1; this.keep = f;
      const A = f as any; A.mode = 'calm'; A.mt = 0; A.pop = 1; A.lastHp = f.hp;
      this.tableUp = true;
    }
    if (i === 2) { g.msg('...', this.X + 480, 250, '#e8d0a0', 1.2); }
  }
  startFight() {
    const g = this.g; this.phase = 'fight'; this.t = 0;
    if (this.room === 0) {
      // the card game goes up: the table's kicked over for cover and the three players come up shooting
      this.tableUp = false; this.addCover(this.X + TABLE_X, 'table'); sfx.wood(true); g.shake = 6; sfx.cards();
      for (let i = 0; i < 10; i++) g.parts.push({ x: this.X + TABLE_X + rnd(-30, 30), y: GROUND - 80, vx: rnd(-220, 220), vy: rnd(-420, -160), life: 1.1, max: 1.1, kind: 'pcard', s: 1, g: 900, rot: rnd(0, 6), vr: rnd(-12, 12) } as any);
      for (const [k, dx] of [['rifle', -78], ['knife', 0], ['brute', 82]] as [string, number][]) {
        const f = this.mk(k, this.X + TABLE_X + dx, GROUND); f.state = 'act'; f.vy = -460; f.onGround = false; f.vx = dx * 1.6; f.face = -1; f.cd = rnd(0.6, 1.2);
      }
      g.msg("IT'S THE BOUNTY HUNTERS! GET 'EM!", this.X + TABLE_X, 190, '#ff6a5a', 1.8);
      g.banner = { text: 'SALOON BRAWL!', sub: '', t: 1.6 };
      if (this.keep) { const A = this.keep as any; A.mode = 'duck'; A.mt = rnd(0.4, 0.8); }
      sfx.musicSpeed(1.14); sfx.bossWhistle();
      this.queue();
    } else if (this.room === 2) {
      // nobody home: a note pinned to the mirror
      this.phase = 'note'; this.noteT = 3.4;
      g.banner = { text: "THEY'RE GONE!", sub: '"GONE TO THE MINE. COME AND GET US.  - R & G"', t: 3.2 };
    } else this.queue();
  }
  queue() { for (const s of ROOMS[this.room].waves[this.wave] || []) this.pend.push({ s, t: s[3] }); }
  mk(kind: string, x: number, y: number) {
    const g = this.g;
    const f = new Foe(kind, x, y); (f as any).wave = -1; f.standX = rnd(220, 380); f.target = g.nearestHero(f.x); g.foes.push(f); return f;
  }
  spawn(s: SSpawn) {
    const g = this.g; const [kind, where, sx] = s; const R = ROOMS[this.room];
    let f: Foe;
    if (where === 'L') { f = this.mk(kind, this.X - 40, GROUND); f.face = 1; }
    else if (where === 'R') { f = this.mk(kind, this.X + VW + 40, GROUND); f.face = -1; }
    else if (where === 'door') { f = this.mk(kind, this.X + sx, GROUND); f.state = 'door'; f.fade = 0; }
    else if (where === 'floor') { f = this.mk(kind, this.X + sx, GROUND); f.state = 'door'; f.fade = 0; }
    else {
      const y = R.gal ? R.gal[2] : GROUND; f = this.mk(kind, this.X + sx, y);
      f.plat = g.plats.find((p) => this.X + sx >= p.x0 && this.X + sx <= p.x1 && Math.abs(p.y - y) < 2) || null;
      f.state = 'drop'; f.fade = 0; f.fixed = kind !== 'knife';
    }
    if (kind === 'sniper' || kind === 'shield' || kind === 'lasso') f.cd = rnd(1.4, 2.2);
  }

  // ------------------------------------------------------------ the bartender
  updKeep(f: Foe, dt: number) {
    const g = this.g; const A = f as any;
    f.st += dt; f.flash = Math.max(0, f.flash - dt);
    if (f.state === 'dying' || f.state === 'dead') { A.mode = 'fall'; if (f.st > 0.9) f.state = 'gone'; return; }
    if (this.phase === 'calm' || A.mode === 'calm') { f.popY = 0; return; }
    const h = g.nearestHero(f.x, GROUND); if (!h) return;
    // shot but still standing: he reels, then ducks
    if (f.hp < A.lastHp) { A.lastHp = f.hp; if (A.mode !== 'duck' && A.mode !== 'move') { A.mode = 'hit'; A.mt = 0.28; } }
    A.mt -= dt;
    const up = A.mode === 'aim' || A.mode === 'fire' || A.mode === 'hold' || A.mode === 'hit';
    A.pop = clamp(A.pop + (up ? 1 : -1) * dt / 0.16, 0, 1);
    f.popY = A.pop >= 0.6 ? 0 : 200; // below the counter nothing can hit him
    if (A.mode !== 'move' && A.mode !== 'duck') f.face = h.x > f.x ? 1 : -1;
    if (A.mode === 'duck') { if (A.mt <= 0) { A.mode = 'move'; A.tx = clamp(h.x + rnd(-200, 200), this.X + BAR_X0, this.X + BAR_X1); A.mt = rnd(0.5, 1.1); } }
    else if (A.mode === 'move') {
      f.x += clamp(A.tx - f.x, -220 * dt, 220 * dt);
      if (A.mt <= 0 && Math.abs(A.tx - f.x) < 4) { A.mode = 'aim'; A.mt = 0.6; A.shots = Math.random() < 0.4 ? 2 : 1; sfx.rack(); }
    } else if (A.mode === 'aim') { if (A.mt <= 0) this.keepFire(f, h); }
    else if (A.mode === 'fire') { if (A.mt <= 0) { A.mode = 'hold'; A.mt = 0.35; } }
    else if (A.mode === 'hold') { if (A.mt <= 0) { if (--A.shots > 0) { A.mode = 'aim'; A.mt = 0.4; } else { A.mode = 'duck'; A.mt = rnd(0.9, 1.6); } } }
    else if (A.mode === 'hit') { if (A.mt <= 0) { A.mode = 'duck'; A.mt = rnd(1.0, 1.6); } }
  }
  keepFire(f: Foe, h: Hero) {
    const g = this.g; const A = f as any; A.mode = 'fire'; A.mt = 0.2;
    const my = KEEP_FEET - 107;
    (f as any).down = -1;
    for (const a of [-0.13, 0, 0.13]) g.foeShoot(f, h, 440, a, 'pellet', my);
    g.shake = Math.max(g.shake, 4); sfx.shotgun();
    // the counter takes it too: splinters and a broken bottle behind him
    if (Math.random() < 0.5) for (let i = 0; i < 4; i++) g.parts.push({ x: f.x + rnd(-30, 30), y: 300 + rnd(-30, 10), vx: rnd(-120, 120), vy: rnd(-220, -60), life: 0.6, max: 0.6, kind: 'glass', s: rnd(2, 4), g: 1400, rot: rnd(0, 6), vr: rnd(-12, 12) });
  }
  invulnerable(f: Foe) { return f.kind === 'barkeep' && f.popY > 0; }

  // ------------------------------------------------------------ out through the window
  startLeap() {
    const g = this.g; this.phase = 'leap';
    this.leap = { t: 0, from: g.heroes.filter((h) => h.alive && !h.out).map((h) => ({ h, x: h.x, y: h.y })), smashed: false };
    for (const h of g.heroes) { h.inv = 3; h.state = 'normal'; h.ladder = null; h.swing = null; }
    sfx.jump();
  }
  // while you leap for the window the game steers the hunters
  heroCtl(h: Hero, dt: number): boolean {
    if (!this.active || this.phase !== 'leap' || !this.leap) return false;
    const L = this.leap; const e = L.from.find((q) => q.h === h); if (!e) return true;
    const k = clamp(L.t / 0.62, 0, 1); const tx = this.X + WIN_X + 40 - e.h.idx * 26;
    h.x = e.x + (tx - e.x) * k; h.y = e.y + (WIN_Y + 40 - e.y) * k - Math.sin(k * Math.PI) * 120;
    h.face = 1; h.onGround = false; h.plat = null; h.vx = 0; h.vy = 0;
    const F = h.def.frames; h.frame = k < 0.5 ? F.rise : F.fall;
    return true;
  }
  updLeap(dt: number) {
    const g = this.g; const L = this.leap!; L.t += g.rdt;
    if (!L.smashed && L.t > 0.45) {
      L.smashed = true; g.slowmo = 0.9; g.shake = 10; sfx.glass(); setTimeout(() => sfx.glass(), 90); sfx.wood(true);
      for (let i = 0; i < 26; i++) g.parts.push({ x: this.X + WIN_X + rnd(-50, 50), y: WIN_Y + rnd(-200, 80), vx: rnd(60, 420), vy: rnd(-260, 60), life: rnd(0.7, 1.2), max: 1.2, kind: 'glass', s: rnd(3, 7), g: 1300, rot: rnd(0, 6), vr: rnd(-14, 14) });
      for (let i = 0; i < 8; i++) g.parts.push({ x: this.X + WIN_X + rnd(-40, 40), y: WIN_Y + rnd(-160, 60), vx: rnd(80, 300), vy: rnd(-200, 0), life: 1, max: 1, kind: 'plank', s: rnd(4, 8), g: 1300, rot: rnd(0, 6), vr: rnd(-12, 12) });
      this.broken = true;
    }
    if (L.t > 1.0 && !this.trans) this.go(() => this.toStreet());
  }
  toStreet() {
    const g = this.g; const W = this.spurWin;
    this.active = false; this.done = true; this.phase = 'out'; this.leap = null;
    g.xMax = LEVEL_END - 20; g.camX = W.x - 420; g.bullets = [];
    for (const f of g.foes) f.state = 'gone';
    g.heroes.forEach((h, k) => {
      h.x = W.x - k * 34; h.y = W.y + 40; h.vx = 0; h.vy = -260; h.onGround = false; h.plat = null; h.ladder = null; h.inv = 2.2; if (h.alive && h.state !== 'downed') h.state = 'normal'; h.face = 1;
    });
    // the glass comes down with you
    for (let i = 0; i < 30; i++) g.parts.push({ x: W.x + rnd(-40, 40), y: W.y + rnd(-50, 30), vx: rnd(-60, 300), vy: rnd(-260, 40), life: rnd(0.8, 1.4), max: 1.4, kind: 'glass', s: rnd(3, 7), g: 1300, rot: rnd(0, 6), vr: rnd(-14, 14) });
    g.slowmo = 0.8; g.shake = 8; sfx.glass();
    sfx.musicSpeed(1); sfx.music(STAGE.music);
    g.msg('BACK ON THE STREET! >>', g.camX + 560, 200, '#ffd36b', 2.2);
  }
  abort() { if (!this.active) return; this.active = false; this.done = true; this.trans = null; this.fade = 0; this.g.xMax = LEVEL_END - 20; sfx.musicSpeed(1); }

  // ------------------------------------------------------------ drawing
  // the room behind everyone: the painting, the piano player, the card game and the bartender behind his counter
  drawBack(c: CanvasRenderingContext2D, t: number) {
    const im = ART.img[ROOMS[this.room].bg]; const S = ART.atlas.saloonfolk;
    if (im) c.drawImage(im, 0, 0, VW, VH); else { c.fillStyle = '#3a1a10'; c.fillRect(0, 0, VW, VH); }
    if (this.room === 0 && S) {
      // the piano player keeps the tune going through the whole fight, unless the lead gets close
      const fr = this.cowerT > 0 ? K.cower : Math.floor(t * (this.phase === 'fight' ? 5.2 : 4)) % 2 ? K.play2 : K.play1;
      drawFrame(c, S, fr, PIANO_X, PIANO_Y, false, 1.39);
      if (this.tableUp) drawFrame(c, S, Math.floor(t / 1.3) % 3 === 2 ? K.cards2 : K.cards1, TABLE_X, GROUND + 4, false, 1.22);
      const f = this.keep; if (f && f.state !== 'gone') this.drawKeep(c, f, t);
    }
    if (this.room === 2 && this.broken) broken(c, 838, 70, 958, 392, 0.12, 7);
  }
  drawKeep(c: CanvasRenderingContext2D, f: Foe, t: number) {
    const S = ART.atlas.saloonfolk!; const A = f as any; const x = f.x - this.g.camX;
    const fr = A.mode === 'calm' ? K.polish : A.mode === 'fall' ? K.fall : A.mode === 'hit' ? K.hit : A.mode === 'fire' ? K.fire : A.mode === 'aim' || A.mode === 'hold' ? K.aim : K.duck;
    const sink = A.mode === 'fall' ? Math.min(1, f.st / 0.6) * 120 : (1 - A.pop) * 110;
    c.save(); c.beginPath(); c.rect(x - 200, 0, 400, COUNTER_Y); c.clip();
    const flip = f.face > 0;
    drawFrame(c, S, fr, x, KEEP_FEET + sink, flip, KEEP_S);
    if (f.flash > 0) { c.globalAlpha = 0.7; drawFrame(c, silhouette(S, '#ffffff'), fr, x, KEEP_FEET + sink, flip, KEEP_S); c.globalAlpha = 1; }
    // a glint off the barrels before he fires
    if (A.mode === 'aim' && A.mt < 0.35 && Math.floor(t * 20) % 2 === 0) {
      const mx = x + (flip ? 1 : -1) * 62, my = KEEP_FEET - 107;
      c.fillStyle = 'rgba(255,214,90,0.95)'; c.beginPath(); c.arc(mx, my, 5, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,214,90,0.7)'; c.lineWidth = 2; c.beginPath(); c.moveTo(mx - 10, my); c.lineTo(mx + 10, my); c.moveTo(mx, my - 10); c.lineTo(mx, my + 10); c.stroke();
    }
    c.restore();
  }
  // out on the street: the GO IN sign over the doors, and the broken window afterwards
  drawStreet(c: CanvasRenderingContext2D, cam: number, t: number) {
    if (!this.spur) return;
    if (this.done) {
      const W = this.spurWin; const x = W.x - cam; if (x < -100 || x > VW + 100) return;
      // the big window you smashed out of
      broken(c, x - 56, W.y - 46, x + 56, W.y + 42, 0.55, 3);
      return;
    }
    if (this.ready()) {
      const x = this.door - cam, p = 0.5 + 0.5 * Math.sin(t * 6);
      c.globalAlpha = 0.6 + 0.4 * p; c.fillStyle = '#ffd36b'; c.beginPath(); c.moveTo(x - 16, GROUND - 168 - p * 8); c.lineTo(x + 16, GROUND - 168 - p * 8); c.lineTo(x, GROUND - 146 - p * 8); c.closePath(); c.fill(); c.globalAlpha = 1;
    }
  }
  drawFade(c: CanvasRenderingContext2D) { if (this.fade > 0) { c.fillStyle = `rgba(8,4,6,${this.fade})`; c.fillRect(0, 0, VW, VH); } }
  goText(): string | null { return this.ready() ? 'GO IN' : null; }
}

// a window with its glass smashed out: the room or the sky shows through (darkened a touch) and jagged teeth of glass
// are left round the frame
function broken(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, dark: number, seed: number) {
  let r = seed * 9301 + 49297; const rn = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  c.save();
  c.fillStyle = `rgba(30,12,18,${dark})`; c.fillRect(x0, y0, x1 - x0, y1 - y0);
  const teeth = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const k0 = i / n, k1 = (i + 1) / n, km = (k0 + k1) / 2 + (rn() - 0.5) / n;
      if (rn() < 0.35) continue;
      const L = (0.06 + rn() * 0.22) * Math.min(x1 - x0, y1 - y0);
      c.beginPath(); c.moveTo(ax + (bx - ax) * k0, ay + (by - ay) * k0); c.lineTo(ax + (bx - ax) * k1, ay + (by - ay) * k1);
      c.lineTo(ax + (bx - ax) * km + nx * L, ay + (by - ay) * km + ny * L); c.closePath();
      c.fillStyle = 'rgba(200,230,245,0.4)'; c.fill(); c.strokeStyle = 'rgba(240,250,255,0.7)'; c.lineWidth = 1; c.stroke();
    }
  };
  const n = Math.max(3, Math.round((x1 - x0) / 16));
  teeth(x0, y0, x1, y0, 0, 1, n); teeth(x1, y1, x0, y1, 0, -1, n);
  teeth(x0, y1, x0, y0, 1, 0, Math.max(3, Math.round((y1 - y0) / 30))); teeth(x1, y0, x1, y1, -1, 0, Math.max(3, Math.round((y1 - y0) / 30)));
  c.restore();
}
