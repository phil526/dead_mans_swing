// Street life for Coldwater Gulch: townsfolk who scatter for cover, things that react to gunfire
// (hanging signs, windows, lanterns, the saloon's batwing doors) and the trains (a far one on the trestle,
// and the one that pulls into the depot during the boss fight with outlaws riding on top).
import { GROUND, BOSS_X } from './level';
import { ART } from './assets';
import * as sfx from './audio';
import type { Game, Bullet, Plat } from './game';
import { Foe, isBoss } from './game';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const VW = 960;
// ---------------------------------------------------------------- data
// townsfolk: [world x where they're met, kind 0 woman, 1 shopkeeper, 2 boy]
const FOLK: [number, number][] = [[470, 0], [760, 2], [1060, 1], [1290, 0], [1560, 2], [2250, 1], [2560, 0], [2800, 2], [3260, 1], [3470, 0], [3700, 2], [4200, 1], [4520, 0], [4700, 2]];
const FOLK_SCALE = [1, 1, 0.8];
const FOLK_SPEED = [200, 175, 235];
// hanging shop signs: [x, hook y, frame 18 boot / 19 horseshoe / 20 tooth]
const SIGNS: [number, number, number][] = [[302, 334, 18], [528, 334, 20], [852, 315, 19], [1092, 315, 18], [2652, 332, 20], [2902, 332, 18], [3360, 328, 19], [3600, 328, 19], [5345, 316, 18], [5768, 316, 20]];
// lamp posts in the gaps between buildings: x
const LAMPS = [760, 1250, 1830, 2400, 3180, 3870, 4250, 4860];
const LAMP_TOP = GROUND - 158;

export interface Folk { kind: number; x: number; y: number; vy: number; dir: number; state: string; st: number; anim: number; fade: number; goal: number | null; scared: number; cowerCd: number }
interface Sign { x: number; y: number; frame: number; ang: number; av: number; hitT: number; hits: number; fall: number; vy: number; dy: number }
interface Lamp { x: number; state: 'hang' | 'fall' | 'broken'; y: number; vy: number; rot: number; vr: number; fire: number; burn: Map<Foe, number> }
interface Win { x: number; y: number; hw: number; hh: number; broken: boolean; seed: number; t: number }
interface Door { x: number; y0: number; y1: number; hw: number; ang: number; av: number }
interface Smoke { u: number; y: number; r: number; t: number; max: number }
export interface Car { frame: number; off: number; w: number; h: number; plat: Plat | null }

export class Life {
  g: Game;
  folk: Folk[] = []; folkNext = 0;
  signs: Sign[] = []; lamps: Lamp[] = []; wins: Win[] = []; doors: Door[] = [];
  bg = { u: 0, on: false, next: 6, whistled: 0, smoke: [] as Smoke[], puffT: 0 };
  train = { state: 'none' as 'none' | 'arrive' | 'stop' | 'leave' | 'done', x: 0, v: 0, t: 0, cars: [] as Car[], len: 0, smoke: [] as { x: number; y: number; r: number; t: number; max: number; vx: number }[], puffT: 0, chuff: 0, scale: 1 };
  constructor(g: Game) {
    this.g = g;
    // the hanging signs, the lamps and the trestle train belong to Coldwater Gulch's street only
    if (g.stage > 1) { this.bg.next = 1e9; } else
    for (const [x, y, frame] of SIGNS) this.signs.push({ x, y, frame, ang: rnd(-0.05, 0.05), av: 0, hitT: 0, hits: 0, fall: 0, vy: 0, dy: 0 });
    if (g.stage === 1) for (const x of LAMPS) this.lamps.push({ x, state: 'hang', y: LAMP_TOP, vy: 0, rot: 0, vr: 0, fire: 0, burn: new Map() });
    for (const b of g.blds) {
      if (b.key === 'sheriff' || b.key === 'tower') continue; // the sheriff's window is boarded up
      for (const w of b.windows) this.wins.push({ x: w.x, y: w.y, hw: b.key === 'bank' ? 15 : 19, hh: b.key === 'bank' ? 40 : b.key === 'stable' ? 12 : 25, broken: false, seed: Math.random() * 1000, t: 0 });
      if (b.key === 'saloon') this.doors.push({ x: b.x + b.w * 0.5, y0: GROUND - 80, y1: GROUND - 28, hw: 31, ang: 0, av: 0 });
    }
  }
  // ------------------------------------------------------------ update
  update(dt: number) {
    const g = this.g;
    // townsfolk appear as the street scrolls in
    while (this.folkNext < FOLK.length && g.camX + VW + 40 > FOLK[this.folkNext][0]) {
      const [x, kind] = FOLK[this.folkNext++];
      if (x < g.camX - 40) continue;
      const queued = this.folk.filter((q) => q.x > g.camX + VW).length;
      this.folk.push({ kind, x: Math.max(x, g.camX + VW + 30 + queued * 110), y: GROUND, vy: 0, dir: -1, state: 'stroll', st: 0, anim: Math.random() * 4, fade: 1, goal: null, scared: 0, cowerCd: 0 });
    }
    for (const p of this.folk) this.updFolk(p, dt);
    this.folk = this.folk.filter((p) => p.state !== 'gone');
    for (const s of this.signs) {
      s.hitT = Math.max(0, s.hitT - dt);
      if (s.fall === 1) {
        // the chain's snapped: it drops on whoever is underneath
        s.vy += 1900 * dt; s.dy += s.vy * dt; s.ang *= 0.96;
        const bottom = s.y + s.dy + 60;
        for (const f of g.foes) if (!f.dead && !isBoss(f) && Math.abs(f.x - s.x) < 46 && bottom > f.y - f.d.h * f.scale && bottom < f.y + 10) { g.hitFoe(f, 6, (s as any).by, 0); g.msg('LOOK OUT BELOW!', f.x, f.y - 140, '#ffd36b', 1); }
        if (bottom >= GROUND) { s.fall = 2; s.dy = GROUND - 60 - s.y; s.vy = 0; sfx.wood(true); g.shake = Math.max(g.shake, 4); g.dust(s.x, GROUND);
          for (let i = 0; i < 6; i++) g.parts.push({ x: s.x + rnd(-20, 20), y: GROUND - 10, vx: rnd(-200, 200), vy: rnd(-260, -80), life: 0.8, max: 0.8, kind: 'plank', s: rnd(4, 8), g: 1300, rot: rnd(0, 6), vr: rnd(-12, 12) }); }
        continue;
      }
      if (s.fall === 2) continue;
      s.av += (-26 * Math.sin(s.ang) - 0.9 * s.av) * dt; s.ang += s.av * dt;
      if (s.ang > Math.PI) s.ang -= Math.PI * 2; if (s.ang < -Math.PI) s.ang += Math.PI * 2;
    }
    for (const l of this.lamps) this.updLamp(l, dt);
    for (const w of this.wins) if (w.broken) w.t += dt;
    for (const d of this.doors) this.updDoor(d, dt);
    // window outlaws take the glass with them when they drop
    for (const f of g.foes) if (f.state === 'dying' && f.st < 0.05 && (f as any).clipY) { const w = this.nearWin(f.x, (f as any).clipY - 34); if (w) this.shatter(w, f.x - (f.vx || 0)); }
    this.updBgTrain(dt);
    this.updTrain(dt);
  }
  danger(x: number) {
    const g = this.g; let near = 1e9, from = x + 1;
    for (const f of g.foes) if (!f.dead && f.state !== 'door' && Math.abs(f.x - x) < Math.abs(near)) { near = f.x - x; from = f.x; }
    for (const b of g.bullets) if (Math.abs(b.x - x) < 260 && Math.abs(b.y - (GROUND - 50)) < 200) return { d: Math.abs(b.x - x), from: b.x - b.vx };
    return { d: Math.abs(near), from };
  }
  updFolk(p: Folk, dt: number) {
    const g = this.g; p.st += dt; p.cowerCd -= dt;
    const sp = FOLK_SPEED[p.kind];
    if (p.state === 'stroll') {
      p.anim += dt * 4; p.x += p.dir * 40 * dt;
      const dz = this.danger(p.x);
      if (dz.d < 560 || g.foes.some((f) => !f.dead && Math.abs(f.x - p.x) < 700)) this.panic(p, dz.from);
    } else if (p.state === 'run') {
      p.anim += dt * 12; p.x += p.dir * sp * dt;
      if (p.goal !== null && Math.abs(p.x - p.goal) < 10) { p.state = 'hide'; p.st = 0; p.x = p.goal; }
      // duck when a bullet whips past close by
      if (p.cowerCd <= 0) for (const b of g.bullets) if (b.life > 0 && Math.abs(b.x - p.x) < 70 && Math.abs(b.y - (GROUND - 50)) < 70 && Math.sign(p.x - b.x) === Math.sign(b.vx || 1)) { if (Math.random() < 0.5) { p.state = 'cower'; p.st = 0; } p.cowerCd = 2.5; break; }
    } else if (p.state === 'cower') {
      if (p.st > 1.0) this.panic(p, this.danger(p.x).from);
    } else if (p.state === 'down') {
      p.vy += 1900 * dt; p.y = Math.min(GROUND, p.y + p.vy * dt);
      if (p.st > 1.6) { p.y = GROUND; this.panic(p, this.danger(p.x).from); p.goal = null; }
    } else if (p.state === 'hide') {
      p.fade -= dt * 3.5; if (p.fade <= 0) p.state = 'gone';
    }
    if (p.x < g.camX - 120 || p.x > g.camX + VW + 160) { if (p.state !== 'stroll' || p.x < g.camX - 120) p.state = 'gone'; }
  }
  panic(p: Folk, from: number) {
    const g = this.g; p.state = 'run'; p.st = 0;
    const away = Math.sign(p.x - from) || -1;
    // nearest doorway on the side away from the trouble (the bank and depot let them in too)
    let best: number | null = null, bd = 380;
    for (const b of g.blds) for (const dx of b.doors) { const d = dx - p.x; if (Math.sign(d) !== away || Math.abs(d) < 70 || dx < g.camX + 40 || dx > g.camX + VW - 40) continue; if (Math.abs(d) < bd) { bd = Math.abs(d); best = dx; } }
    p.goal = best; p.dir = best !== null ? (Math.sign(best - p.x) || away) : away;
    if (Math.random() < 0.6 && p.scared === 0) { this.g.msg(['EEK!', 'HELP!', 'MAMA!'][p.kind], p.x, GROUND - 110, '#ffffff', 0.7); }
    p.scared++;
  }
  // ------------------------------------------------------------ bullets: returns true if the bullet is used up
  bullet(b: Bullet, ox: number, oy: number): boolean {
    const g = this.g;
    if (!b.foe && b.kind !== 'dyn') {
      for (const p of this.folk) {
        if (p.state === 'down' || p.state === 'hide' || p.fade < 0.6) continue;
        const s = FOLK_SCALE[p.kind]; const h = (p.state === 'cower' ? 60 : 96) * s;
        if (b.x > p.x - 16 * s && b.x < p.x + 16 * s && b.y > p.y - h && b.y < p.y) {
          p.state = 'down'; p.st = 0; p.vy = -220; p.dir = Math.sign(b.vx) || p.dir;
          const who = b.owner; if (who) { who.score = Math.max(0, who.score - 500); }
          g.x.stats.folk++; if (who) who.combo = 0;
          g.msg('-$500  INNOCENT!', p.x, p.y - 110, '#ff6a6a', 1.2); g.spark(b.x, b.y, 2); sfx.civHurt(p.kind);
          return !b.pierce;
        }
      }
    }
    if (b.kind === 'dyn') return false;
    for (const s of this.signs) {
      const L = 34; const cx = s.x + Math.sin(-s.ang) * L * 0.6, cy = s.y + Math.cos(s.ang) * L * 0.6 + 6;
      if (s.fall) continue;
      if (Math.abs(b.x - cx) < 20 && Math.abs(b.y - cy) < 20 && s.hitT <= 0) {
        if (!b.foe && ++s.hits >= 3) { s.fall = 1; s.vy = -80; (s as any).by = b.owner; sfx.knock(); g.msg('SNAP!', s.x, s.y - 20, '#ffd36b', 0.7); return !b.pierce; }
        s.av += (b.vx >= 0 ? -1 : 1) * rnd(6, 8.5) * (b.foe ? 0.7 : 1); s.hitT = 0.08; sfx.knock(); g.spark(b.x, b.y, 2);
        for (let i = 0; i < 2; i++) g.parts.push({ x: b.x, y: b.y, vx: rnd(-120, 120), vy: rnd(-200, -60), life: 0.6, max: 0.6, kind: 'chip', s: rnd(2, 3), g: 1200, rot: 0, vr: rnd(-10, 10) });
        return !b.pierce;
      }
    }
    for (const l of this.lamps) if (l.state === 'hang' && Math.abs(b.x - (l.x + 13)) < 11 && b.y > l.y + 14 && b.y < l.y + 52) { this.dropLamp(l, b.vx); return !b.pierce; }
    for (const d of this.doors) if (b.y > d.y0 && b.y < d.y1 && Math.min(ox, b.x) < d.x + d.hw && Math.max(ox, b.x) > d.x - d.hw) { d.av += (Math.sign(b.vx) || 1) * 9; }
    if (b.t > 0.06) for (const w of this.wins) {
      if (w.broken) continue;
      if (b.x > w.x - w.hw && b.x < w.x + w.hw && b.y > w.y - w.hh && b.y < w.y + w.hh) {
        const angled = Math.abs(b.vy) > Math.abs(b.vx) * 0.25;
        if (angled || Math.random() < (b.foe ? 0.15 : 0.35)) this.shatter(w, ox);
      }
    }
    return false;
  }
  boom(x: number, y: number, s: number) {
    for (const w of this.wins) if (!w.broken && Math.hypot(w.x - x, w.y - y) < 150 * s) this.shatter(w, x);
    for (const l of this.lamps) if (l.state === 'hang' && Math.abs(l.x - x) < 120 * s) this.dropLamp(l, l.x - x);
    for (const sg of this.signs) if (!sg.fall && Math.abs(sg.x - x) < 160 * s && Math.abs(sg.y - y) < 200) sg.av += Math.sign(sg.x - x || 1) * -10;
    for (const p of this.folk) if ((p.state === 'run' || p.state === 'stroll' || p.state === 'cower') && Math.abs(p.x - x) < 110 * s) { p.state = 'down'; p.st = 0; p.vy = -300; }
  }
  nearWin(x: number, y: number) { let best: Win | null = null, d = 70; for (const w of this.wins) { const dd = Math.hypot(w.x - x, w.y - y); if (!w.broken && dd < d) { d = dd; best = w; } } return best; }
  shatter(w: Win, fromX: number) {
    w.broken = true; w.t = 0; sfx.glass();
    const dir = Math.sign(w.x - fromX) || 1;
    for (let i = 0; i < 12; i++) this.g.parts.push({ x: w.x + rnd(-w.hw, w.hw), y: w.y + rnd(-w.hh, w.hh), vx: dir * rnd(20, 160) + rnd(-60, 60), vy: rnd(-180, 20), life: rnd(0.5, 0.9), max: 0.9, kind: 'glass', s: rnd(2, 5), g: 1500, rot: rnd(0, 6), vr: rnd(-14, 14) });
  }
  dropLamp(l: Lamp, vx: number) {
    l.state = 'fall'; l.vy = -120; l.vr = (Math.sign(vx) || 1) * rnd(4, 7); sfx.knock();
    this.g.spark(l.x + 13, l.y + 30, 2);
  }
  updLamp(l: Lamp, dt: number) {
    const g = this.g;
    if (l.state === 'fall') {
      l.vy += 1900 * dt; l.y += l.vy * dt; l.rot += l.vr * dt;
      if (Math.random() < 0.5) g.parts.push({ x: l.x + 13, y: l.y + 30, vx: rnd(-20, 20), vy: rnd(-60, -20), life: 0.25, max: 0.25, kind: 'spark', s: 2 });
      if (l.y + 52 >= GROUND) { l.state = 'broken'; l.y = GROUND - 52; l.fire = 7; sfx.glass(); sfx.fireWhoosh(); g.shake = Math.max(g.shake, 3);
        for (let i = 0; i < 8; i++) g.parts.push({ x: l.x + 13, y: GROUND - 6, vx: rnd(-140, 140), vy: rnd(-200, -40), life: rnd(0.4, 0.8), max: 0.8, kind: 'glass', s: rnd(2, 4), g: 1500, rot: rnd(0, 6), vr: rnd(-14, 14) }); }
    }
    if (l.state === 'broken' && l.fire > 0) {
      l.fire -= dt; const k = Math.min(1, l.fire / 1.5);
      if (Math.random() < 0.8 * k + 0.1) g.parts.push({ x: l.x + 13 + rnd(-22, 22) * (0.5 + k * 0.5), y: GROUND - 2, vx: rnd(-15, 15), vy: rnd(-110, -60), life: rnd(0.35, 0.7), max: 0.7, kind: 'fire', s: rnd(6, 11) * (0.5 + k * 0.5) });
      if (Math.random() < 0.08) g.parts.push({ x: l.x + 13 + rnd(-10, 10), y: GROUND - 40, vx: rnd(-10, 10), vy: rnd(-50, -30), life: 1.2, max: 1.2, kind: 'smoke', s: rnd(10, 16), col: '#3a2a2a' });
      // the flames sting any outlaw who walks through them
      for (const f of g.foes) {
        if (f.dead || isBoss(f) || f.y < GROUND - 4 || Math.abs(f.x - (l.x + 13)) > 26 * (0.4 + k * 0.6)) continue;
        const last = l.burn.get(f) || -9; if (g.time - last < 0.6) continue;
        l.burn.set(f, g.time); g.hitFoe(f, 1, undefined, 0); g.msg('HOT!', f.x, f.y - 120, '#ffb040', 0.6);
      }
    }
  }
  updDoor(d: Door, dt: number) {
    const g = this.g; let push = 0;
    const bodies: [number, number, number][] = [];
    for (const h of g.heroes) if (h.alive) bodies.push([h.x, h.vx, h.y]);
    for (const f of g.foes) if (!f.dead) bodies.push([f.x, f.vx, f.y]);
    for (const p of this.folk) if (p.state === 'run') bodies.push([p.x, p.dir * 200, p.y]);
    for (const [x, vx, y] of bodies) if (Math.abs(x - d.x) < d.hw + 8 && y > d.y0 && Math.abs(vx) > 30) push = Math.sign(vx);
    if (push) { d.ang += (push * 1.25 - d.ang) * Math.min(1, dt * 16); d.av = push * 2; if (!(d as any).creak) { sfx.creak(); (d as any).creak = 1; } }
    else { d.av += (-70 * d.ang - 2.6 * d.av) * dt; d.ang += d.av * dt; (d as any).creak = 0; }
    d.ang = Math.max(-1.45, Math.min(1.45, d.ang));
  }
  // ------------------------------------------------------------ the far train on the trestle (sky coordinates)
  updBgTrain(dt: number) {
    const g = this.g; const B = this.bg; const S = SKY_S;
    if (!B.on) {
      B.next -= dt;
      if (B.next <= 0 && !g.boss && this.train.state === 'none') { B.on = true; B.u = (g.camX * SKY_PAR - 40) / S - BG_LEN; B.whistled = 0; }
    } else {
      B.u += 58 * dt;
      const sx = B.u * S - g.camX * SKY_PAR;
      if (B.whistled === 0 && sx > -20) { B.whistled = 1; sfx.whistle(0.35); }
      if (B.whistled === 1 && sx > VW * 0.55) { B.whistled = 2; sfx.whistle(0.28); }
      B.puffT -= dt; if (B.puffT <= 0) { B.puffT = 0.22; B.smoke.push({ u: B.u + BG_LEN - 12, y: 0, r: 3, t: 0, max: rnd(2.2, 3) }); }
      if ((B.u - BG_LEN) * S - g.camX * SKY_PAR > VW + 30) { B.on = false; B.next = rnd(26, 38); }
    }
    for (const s of B.smoke) { s.t += dt; s.u -= 16 * dt; s.y -= 11 * dt; s.r += 6 * dt; }
    B.smoke = B.smoke.filter((s) => s.t < s.max);
  }
  // ------------------------------------------------------------ the boss train
  callTrain() {
    const T = this.train; if (T.state !== 'none') return;
    const at = ART.atlas.train; if (!at) { T.state = 'done'; return; }
    // scale so the locomotive stands about 2.4 people tall
    const s = 212 / at.frames[0][3]; T.scale = s;
    let off = 0; T.cars = [];
    for (const fr of [0, 1, 2, 3, 2]) { const f = at.frames[fr]; const w = f[2] * s, h = f[3] * s; T.cars.push({ frame: fr, off, w, h, plat: null }); off += w + 6; }
    T.len = off; T.x = BOSS_X + VW + 40; T.v = -560; T.state = 'arrive'; T.t = 0;
    sfx.whistle(1); this.g.msg('TRAIN COMING!', BOSS_X + VW - 200, 150, '#ffd36b', 1.6);
  }
  updTrain(dt: number) {
    const T = this.train; const g = this.g; if (T.state === 'none' || T.state === 'done') return;
    T.t += dt;
    const stopX = BOSS_X + 30 - T.cars[2].off; // the first coach and the boxcar fill the arena
    if (T.state === 'arrive') {
      const d = T.x - stopX; T.v = -Math.max(40, Math.min(560, Math.sqrt(Math.max(0, d) * 2 * 330)));
      T.x += T.v * dt;
      if (d < 200 && !(T as any).braked) { (T as any).braked = 1; sfx.brake(); }
      if (T.x <= stopX + 1) { T.x = stopX; T.v = 0; T.state = 'stop'; T.t = 0; this.trainStop(); }
    } else if (T.state === 'stop') {
      if (T.t > 9 || (T.t > 4 && !g.foes.some((f) => (f as any).onTrain && !f.dead))) { T.state = 'leave'; T.t = 0; this.trainLeave(); sfx.whistle(0.8); }
    } else if (T.state === 'leave') {
      T.v = Math.max(-640, T.v - 260 * dt); T.x += T.v * dt;
      if (T.x + T.len < BOSS_X - 60) { T.state = 'done'; }
    }
    // steam chuffs and smoke from the stack
    const speed = Math.abs(T.v);
    T.chuff -= dt * (speed > 5 ? 1.2 + speed / 120 : 0.5);
    if (T.chuff <= 0 && T.state !== 'done') { T.chuff = 1; sfx.chuff(speed > 5 ? 0.5 : 0.25); }
    T.puffT -= dt; const stackX = T.x + T.cars[0].w * 0.24, stackY = GROUND - T.cars[0].h + 6;
    if (T.puffT <= 0) { T.puffT = speed > 5 ? 0.09 : 0.3; T.smoke.push({ x: stackX, y: stackY, r: 10, t: 0, max: rnd(1.2, 1.8), vx: -T.v * 0.2 + rnd(-20, 20) }); }
    for (const s of T.smoke) { s.t += dt; s.x += s.vx * dt; s.y -= 70 * dt; s.r += 26 * dt; }
    T.smoke = T.smoke.filter((s) => s.t < s.max);
    if (T.state === 'stop' && Math.random() < 0.08) g.parts.push({ x: T.x + rnd(40, 160), y: GROUND - 10, vx: rnd(-60, 60), vy: rnd(-40, -10), life: 0.9, max: 0.9, kind: 'smoke', s: rnd(10, 18), col: '#e8e0e0' });
  }
  trainStop() {
    const T = this.train; const g = this.g;
    // roof line measured from the art (passenger car / boxcar), so the outlaws stand on it, not above it
    for (const c of T.cars) if (c.frame >= 2) { const e = c.frame === 2 ? 0.075 : 0.06, k = c.frame === 2 ? 180 / 196 : 172 / 173; c.plat = { x0: T.x + c.off + c.w * e, x1: T.x + c.off + c.w * (1 - e), y: GROUND - 2 - c.h * k }; g.plats.push(c.plat); }
    sfx.chuff(0.8);
    // outlaws ride in on the roofs, shoot down for a moment, then jump off
    const roofs = T.cars.filter((c) => c.plat && c.plat.x0 < g.camX + VW - 40);
    const kinds = ['rifle', 'knife', 'rifle', 'bomb'];
    roofs.slice(0, 3).forEach((c, i) => {
      for (let k = 0; k < (i === 0 ? 2 : 1); k++) {
        const f = new Foe(kinds[(i + k) % kinds.length], c.plat!.x0 + c.w * (0.3 + k * 0.4), c.plat!.y);
        f.plat = c.plat; f.onGround = true; f.state = 'drop'; f.fade = 0; f.fixed = f.kind !== 'knife'; f.face = -1; (f as any).onTrain = true;
        f.target = g.nearestHero(f.x); f.standX = rnd(200, 360); g.foes.push(f);
      }
    });
    g.msg('OUTLAWS ON THE ROOF!', g.camX + VW / 2, 140, '#ff9a5a', 1.4);
  }
  trainLeave() {
    const g = this.g;
    for (const c of this.train.cars) if (c.plat) {
      const p = c.plat; g.plats = g.plats.filter((q) => q !== p);
      for (const h of g.heroes) if (h.plat === p) { h.plat = null; h.onGround = false; }
      for (const f of g.foes) if (f.plat === p) { f.plat = null; f.onGround = false; f.fixed = false; f.vy = -260; f.vx = rnd(-120, 120); }
      c.plat = null;
    }
  }
}
// sky layer geometry shared with main.ts: the trestle's deck in sky-image pixels
export const SKY_S = 0.68, SKY_Y = -58, SKY_PAR = 0.1, SKY_W = 1672;
export const BG_LEN = 300;
export function deckY(localX: number) { return localX < 790 ? 669 : 669 - (localX - 790) * (54 / 882); }
export function skyLocal(u: number) { const k = Math.floor(u / SKY_W); const r = u - k * SKY_W; return (k & 1) ? SKY_W - r : r; }
