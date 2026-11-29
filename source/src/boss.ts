// The showdown with "Gentleman" Gideon Vance: an opening cut-scene, telegraphed attacks, a quick-draw duel,
// the whole arena as his stage (depot roof, water tower, train roofs), card tricks, a breakable arena (water tower,
// depot bell), henchmen whistled in by health, a hatless last stand, a train-top chase and a slow-motion finish.
import { Ride } from './ride';
import { Scenery, updScenery } from './scenery';
import { GROUND, BOSS_X } from './level';
import { ART } from './assets';
import * as sfx from './audio';
import { blankPad } from './input';
import type { Act } from './input';
import type { Game, Hero, Plat, Bld } from './game';
import { Foe, FOE } from './game';

const VW = 960, VH = 540; const G = 1900;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const INTRO_LINE = 'Coldwater belongs to the Ironhand line now. Let\'s see your hand, friend.';
export const ESCAPE_LINE = 'You\'ll never catch the 4:15, partner!';
export const LAST_LINE = 'Six cars of my best men, and still you come. Fine. This is the last stop, hunters.';
// where each carriage's roof really is, measured from the train art: [left, right] as fractions of the car's width, height above the rails
const ROOF: Record<number, [number, number, number]> = { 2: [0.075, 0.925, 180], 3: [0.06, 0.94, 172], 1: [0.12, 0.88, 146], 0: [0.01, 0.24, 176] };
const TYPE_RATE = 40;
const DUEL_COUNT0 = 2.4, DUEL_STEP = 1.0; // the duel's 3-2-1 count, one second a beat, then DRAW! on the next beat
const DUEL_WIN = 2.0; // after DRAW! the player always gets two full seconds before Gideon fires
const GAUNTLET = 6;
// B9. the runaway engine: how far (ground px) to the broken Silver Creek bridge when it starts, the last point the brake can still stop
// the train, and how far out the brakes start to really bite (inside it the speed falls like a constant deceleration to the edge)
export const RUN_D0 = 9600, RUN_LATE = 1600, RUN_BITE = 2850, RUN_EDGE = 24;
const QTE_ACTS: Act[] = ['fire', 'jump', 'move'];
export interface Run {
  t: number; R: number; ph: 'wait' | 'go' | 'qte' | 'brake' | 'late' | 'bail' | 'stopped' | 'crash' | 'end'; pt: number;
  hero: Hero | null; seq: Act[]; step: number; win: number; slip: number; bx: number; fall: number; bonus: number; flash: number;
  // the painted engine once it leaves the rails: dx = its centre past the broken end, falling to the canyon floor; hit = seconds since it landed
  eg?: { dx: number; y: number; vx: number; vy: number; t: number; hit: number } | null; camY?: number;
}
// the Silver Creek canyon floor (world y), far below the track
export const CANYON_FLOOR = GROUND + 300;
const EVADE_AT = 8; // this much damage in one burst (no 1.5 s gap) and he jumps away
export const DUEL_AT = 0.1; // the duel finisher starts once he's down to 10% // carriages of outlaws before Gideon's car
// window centres on a passenger car (fraction of its width, the sprite is drawn flipped)
const WINS = [0.234, 0.344, 0.454, 0.562, 0.672, 0.782];

export type Stage = 'intro' | 'fight' | 'duel' | 'escape' | 'ride' | 'chase' | 'laststop' | 'finish';
// a passenger window: hit = shot through (seconds since), fear = how scared (0..1), blind = roller blind pulled down (0..1), wait = delay before they reach for it, v = which passenger
export interface Pax { x0: number; x1: number; y0: number; y1: number; hit: number; duck: number; fear: number; blind: number; wait: number; v: number }
// civilian coaches (atlas 'coaches', drawn unflipped): roof [left, right, height] and the passenger windows [centre, width, top, bottom] as fractions
export const COACH: { roof: [number, number, number]; wins: [number, number, number, number][] }[] = [
  { roof: [0.08, 0.92, 175], wins: [0.244, 0.352, 0.46, 0.568, 0.676, 0.785].map((c) => [c, 0.085, 0.275, 0.58] as [number, number, number, number]) },
  { roof: [0.08, 0.92, 177], wins: [0.274, 0.514, 0.753].map((c) => [c, 0.2125, 0.36, 0.633] as [number, number, number, number]) },
];
export interface ChaseCar { frame: number; x: number; w: number; h: number; plat: Plat; civ: number; pax: Pax[]; gone?: boolean; landed?: boolean }
interface Later { t: number; fn: () => void }

export class BossFight {
  g: Game; f: Foe; stage: Stage = 'intro'; t = 0; st = 0;
  musicOn = false; lock = true; cine = 0; dim = 0; fade = 0;
  line = ''; lineN = 0; lineT = 0; coin: { x: number; y: number; vy: number; spin: number } | null = null; coinDone = false;
  drawT = 0; drawText = 'DRAW!';
  duelDone = false;
  duel: { t: number; cue: number; win: number; res: '' | 'win' | 'early' | 'slow'; resT: number; hero: Hero | null } | null = null;
  calls = new Set<number>(); phase3 = false; escaped = false;
  tower: { b: Bld; legs: [number, number]; state: 'up' | 'fall' | 'down'; ang: number; av: number; jig: number; burst: boolean } | null = null;
  flood: { x: number; v: number; t: number; hit: Set<any>; level: number } | null = null;
  bell: { x: number; y: number; ang: number; av: number; cd: number; hitT: number } | null = null;
  chase: { cars: ChaseCar[]; x0: number; x1: number; scroll: number; speed: number; spawnT: number; riderT: number; t: number; gate: number; lock: boolean; left: number; gx: number } | null = null;
  countN = 0; countT = 0; readonly countAt = DUEL_COUNT0; carsDone = false; duelWait = 0;
  finish: { t: number; by: Hero | null; stamped: boolean; bonus: number } | null = null;
  hat: { x: number; y: number; vx: number; vy: number; rot: number; vr: number; floor: number; landed: boolean; plat: Plat | null } | null = null;
  dmgBy = new Map<Hero, number>();
  ride: Ride | null = null; rodeDone = false; skipReq = false; scen = new Scenery();
  later: Later[] = [];
  // B1: Gideon shoots the coupling ahead of you; every car behind it drifts back (cutAt = first car still on the train)
  drift: { cut: number; v: number; t: number } | null = null; cutAt = 0; cutCam = 0;
  run: Run | null = null;
  // horses whose outlaws have leapt onto the train, peeling away riderless
  loose: { x: number; t: number }[] = [];

  constructor(g: Game, f: Foe) {
    this.g = g; this.f = f;
    const tb = g.blds.find((b) => b.key === 'tower' && b.x > BOSS_X);
    if (tb) this.tower = { b: tb, legs: [7, 7], state: 'up', ang: 0, av: 0, jig: 0, burst: false };
    const depot = g.blds.find((b) => b.key === 'depot');
    if (depot) this.bell = { x: depot.x + depot.w * 0.07 - 22, y: GROUND - 152, ang: 0, av: 0, cd: 0, hitT: 0 };
    // the cut-scene: he arrives on the depot roof, the stage music drops away
    f.state = 'intro'; f.fade = 0; f.face = -1; this.line = INTRO_LINE;
    sfx.musicLevel(0.12, 0.6);
  }
  get busy() { return this.stage === 'intro' || this.stage === 'laststop' || this.stage === 'duel' || this.stage === 'escape' || this.stage === 'finish'; }
  invulnerable(f: Foe) { return f === this.f && (f.state === 'intro' || f.state === 'duel' || f.state === 'escape' || (!!this.chase && !this.carsDone)); }
  after(t: number, fn: () => void) { this.later.push({ t, fn }); }
  dmg(h: Hero, d: number) { this.dmgBy.set(h, (this.dmgBy.get(h) || 0) + d); }

  // ------------------------------------------------------------ input: during cut-scenes the heroes hold still
  input() {
    if (this.ride) this.ride.input();
    const Rn = this.run;
    if (Rn && (Rn.ph === 'qte' || Rn.ph === 'late')) for (const h of this.g.heroes) {
      if (!h.alive || h.out) continue;
      if (Rn.ph === 'qte' && h === Rn.hero) {
        const want = Rn.seq[Rn.step]; const hit = (['fire', 'jump', 'move'] as Act[]).filter((a) => (h.pad as any)[a + 'P']);
        if (hit.length) { if (hit.includes(want)) this.qteGood(); else this.qteSlip('WRONG LEVER!'); }
        h.pad = blankPad();
      } else if (Rn.ph === 'late' && h.pad.jumpP) this.bail(h);
    }
    if (!this.lock) return;
    for (const h of this.g.heroes) {
      if (this.stage === 'duel' && h.alive && !h.out && h.pad.fireP) this.duelFire(h);
      if (this.stage === 'laststop' && (h.pad.fireP || h.pad.jumpP || h.pad.startP)) this.skipReq = true;
      h.pad = blankPad();
    }
  }

  // ------------------------------------------------------------ per frame
  update(dt: number, rdt: number) {
    const g = this.g, f = this.f; this.t += rdt; this.st += rdt;
    const open = this.run && (this.run.ph === 'stopped' || this.run.ph === 'bail' || this.run.ph === 'crash'); // let the canyon show
    this.cine += ((this.lock && !open ? 1 : 0) - this.cine) * Math.min(1, rdt * 6);
    this.dim += ((this.stage === 'duel' && (!this.duel || this.duel.resT < 0.7) ? 1 : 0) - this.dim) * Math.min(1, rdt * 4);
    this.drawT = Math.max(0, this.drawT - rdt); this.duelWait = Math.max(0, this.duelWait - dt);
    for (const l of this.later) { l.t -= dt; if (l.t <= 0) l.fn(); }
    this.later = this.later.filter((l) => l.t > 0);
    if (this.stage === 'intro') this.updIntro(rdt);
    else if (this.stage === 'duel') this.updDuel(rdt);
    else if (this.stage === 'escape') this.updEscape(rdt);
    else if (this.stage === 'ride') this.updRide(dt);
    else if (this.stage === 'laststop') this.updLastStop(rdt);
    else if (this.stage === 'finish') this.updFinish(this.run && this.run.ph !== 'end' && this.run.ph !== 'wait' ? dt : rdt); // the runaway's slow-motion beat
    if (this.chase && this.stage !== 'escape' && this.stage !== 'laststop') this.updChase(dt);
    else if (this.chase && this.stage === 'laststop') { const C = this.chase; C.scroll += C.speed * dt; this.smoke(dt); }
    if ((this.stage === 'fight' || this.stage === 'chase') && !f.dead) this.thresholds();
    if (this.drift) this.updDrift(dt);
    if (this.ride || this.chase) updScenery(this, dt);
    this.updTower(dt); this.updFlood(dt); this.updBell(dt); this.updHat(dt);
  }

  // ------------------------------------------------------------ 1. the entrance
  updIntro(dt: number) {
    const f = this.f, t = this.st;
    f.fade = Math.min(1, t * 2);
    if (t > 0.7 && !this.coin && !this.coinDone) { this.coin = { x: f.x - 16, y: f.y - 92, vy: -620, spin: 0 }; sfx.coinFlip(); }
    if (this.coin) { const c = this.coin; c.vy += 1500 * dt; c.y += c.vy * dt; c.spin += dt * 22; if (c.vy > 0 && c.y >= f.y - 92) { this.coin = null; this.coinDone = true; sfx.coinLand(); } }
    if (t > 1.4) {
      if (!this.lineT) sfx.bossIntro();
      this.lineT += dt; const n = Math.min(this.line.length, Math.floor(this.lineT * TYPE_RATE));
      if (n > this.lineN && n % 3 === 0) sfx.blip(); this.lineN = n;
    }
    // any button hurries the speech along
    const end = 1.4 + this.line.length / TYPE_RATE + 1.0;
    if (t > end) {
      this.line = ''; this.lineN = 0; this.lineT = 0;
      this.drawText = 'DRAW!'; this.drawT = 0.9; sfx.draw(); this.musicOn = true; sfx.musicLevel(1, 0.05);
      f.state = 'act'; f.st = 0; f.cd = 1.1; (f as any).move = 2.4; this.stage = 'fight'; this.lock = false; this.st = 0;
    }
  }

  // ------------------------------------------------------------ the boss himself
  updBoss(f: Foe, dt: number) {
    const g = this.g; const A = f as any;
    if (f.state === 'dying') {
      f.vy += G * dt; f.x += f.vx * dt; f.vx *= 0.96; const car = this.chase ? this.carAt(f.x) : null; if (car && f.x > car.plat.x0 && f.x < car.plat.x1 && f.y <= car.plat.y + 4) f.plat = car.plat; const floor = f.plat ? f.plat.y : GROUND;
      f.y = Math.min(floor, f.y + f.vy * dt); if (f.y >= floor) f.vy = 0;
      if (f.st > 2.4) { f.state = 'dead'; f.st = 0; }
      return;
    }
    if (f.state === 'dead' || f.state === 'intro' || f.state === 'duel') return;
    if (A.cut) { this.updCut(f, dt); return; }
    if (f.state === 'escape') { f.vy += G * 0.6 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.onGround = false; return; }
    const h = g.nearestHero(f.x, f.y); if (!h) return;
    f.phase = f.hp < FOE.boss.hp * 0.5 ? 1 : 0;
    A.post = Math.max(0, (A.post || 0) - dt);
    // airborne: finish the hop
    if (!f.onGround) {
      f.vy += G * dt; f.y += f.vy * dt; f.x += f.vx * dt;
      const to: Plat | null = A.toPlat && g.plats.includes(A.toPlat) ? A.toPlat : null; const floor = to ? to.y : GROUND;
      if (f.vy > 0 && f.y >= floor) { f.y = floor; f.vy = 0; f.vx = 0; f.onGround = true; f.plat = to; g.dust(f.x, f.y); A.took = 0; }
      if (this.chase && f.y >= GROUND) { const c = this.carAt(f.x) || this.chase.cars[2]; f.x = clamp(f.x, c.plat.x0 + 30, c.plat.x1 - 30); f.y = c.plat.y; f.plat = c.plat; f.onGround = true; f.vy = 0; }
      return;
    }
    if (f.plat && !g.plats.includes(f.plat)) { f.plat = null; f.onGround = false; A.toPlat = null; return; } // the train left from under him
    f.face = h.x > f.x ? 1 : -1;
    // no bullet sponge: a burst of hits and he leaps clear (not while caught reloading, that window is yours)
    A.tookT = (A.tookT || 0) + dt; if (A.tookT > 1.5) A.took = 0;
    if (A.took >= EVADE_AT && f.stun <= 0 && !(A.reload > 0) && !(A.reloadIn > 0) && !(this.chase && !this.carsDone)) {
      A.took = 0; A.tell = 0; A.post = 0; this.hop(f, h, true);
      if (!f.onGround) { this.g.msg(this.phase3 ? 'NOT TODAY!' : 'TOO HOT FOR ME!', f.x, f.y - 160, '#ff9a5a', 1); sfx.swoosh(); }
      return;
    }
    if (f.stun > 0) { A.tell = 0; A.reload = 0; A.reloadIn = 0; return; }
    A.move = (A.move ?? 3) - dt;
    if (A.tell > 0) { A.tell -= dt; if (A.tell <= 0) { A.tell = 0; this.attack(f, h, A.tellKind); } return; }
    if (A.reloadIn > 0) { A.reloadIn -= dt; if (A.reloadIn <= 0) { A.reloadIn = 0; this.startReload(f); } return; }
    if (A.reload > 0) {
      A.reload -= dt; f.vx = 0;
      if (A.reload <= 0) { A.reload = 0; f.cd = Math.min(f.cd, 0.45); A.move = Math.max(A.move, 0.6); sfx.rack(); }
      return;
    }
    if (this.chase && !this.carsDone) { f.vx = 0; f.cd = Math.max(f.cd, 0.6); A.move = Math.max(A.move, 1); f.face = h.x > f.x ? 1 : -1; return; } // waits on the last carriage
    if (A.move <= 0) { this.hop(f, h); return; }
    if (this.chase && (f.x > g.camX + VW - 30 || !this.carsDone)) { f.cd = Math.max(f.cd, 0.6); if (!this.carsDone) { f.vx = 0; const h = g.nearestHero(f.x, f.y); if (h) f.face = h.x > f.x ? 1 : -1; } return; } // waits up ahead on the train
    f.cd -= dt;
    if (f.cd <= 0) this.windUp(f, h);
  }
  // 4. he uses the whole arena: depot roof, water tower, train roofs, the street
  // called from game.ts when a hit lands on him
  hurt(f: Foe, d: number) { const A = f as any; if (f !== this.f || f.state !== 'act') return; A.took = (A.took || 0) + d; A.tookT = 0; }
  hop(f: Foe, h: Hero, far = false) {
    const g = this.g; const A = f as any;
    const spots: (Plat | null)[] = [];
    if (this.chase) spots.push(this.chase.cars[GAUNTLET].plat);
    else {
      spots.push(null, null);
      const roof = g.plats.find((p) => p.x0 > BOSS_X - 50 && p.x0 < BOSS_X + 600 && p.y < GROUND - 100 && p.y > GROUND - 200 && !this.isTrain(p));
      if (roof) spots.push(roof);
      if (this.tower && this.tower.state === 'up') { const tp = this.towerPlat(); if (tp) spots.push(tp); }
      for (const c of g.life.train.cars) if (c.plat) spots.push(c.plat);
    }
    const lo = g.camX + 70, hi = g.camX + VW - 70;
    const ok = spots.filter((p) => (this.chase || p !== f.plat) && (!p || (p.x1 - 40 > lo && p.x0 + 40 < hi)) && (!this.chase || Math.abs(((p!.x0 + p!.x1) / 2) - f.x) < 900));
    if (!f.plat) { const i = ok.indexOf(null); if (i >= 0) ok.splice(i, 1); if (ok.indexOf(null) >= 0) ok.splice(ok.indexOf(null), 1); }
    // jumping clear of trouble: the spot furthest from the hunter
    if (far && ok.length > 1) { const cx = (p: Plat | null) => (p ? (p.x0 + p.x1) / 2 : (h.x > g.camX + VW / 2 ? g.camX + 150 : g.camX + VW - 150)); ok.sort((a, b) => Math.abs(cx(b) - h.x) - Math.abs(cx(a) - h.x)); ok.length = 1; }
    const to = ok.length ? ok[Math.floor(Math.random() * ok.length)] : null;
    if (to === undefined || (this.chase && !to)) { A.move = 1; return; }
    let tx: number;
    if (to) tx = clamp(far ? (Math.abs(to.x0 - h.x) > Math.abs(to.x1 - h.x) ? to.x0 + 50 : to.x1 - 50) : rnd(to.x0 + 40, to.x1 - 40), Math.max(lo, to.x0 + 30), Math.min(hi, to.x1 - 30));
    else { const side = h.x > g.camX + VW / 2 ? -1 : 1; tx = clamp(h.x + side * rnd(220, 340), lo + 40, hi - 40); }
    const ty = to ? to.y : GROUND;
    const T = Math.abs(tx - f.x) > 400 ? 0.9 : 0.75;
    f.vx = (tx - f.x) / T; f.vy = (ty - f.y - 0.5 * G * T * T) / T; f.onGround = false; f.plat = null; A.toPlat = to;
    A.move = this.phase3 ? rnd(1.8, 2.6) : f.phase ? rnd(2.4, 3.4) : rnd(3, 4.2);
    sfx.jump();
  }
  isTrain(p: Plat) { return this.g.life.train.cars.some((c) => c.plat === p); }
  towerPlat(): Plat | undefined { const b = this.tower?.b; if (!b) return undefined; return this.g.plats.find((p) => p.x0 >= b.x && p.x1 <= b.x + b.w + 1 && p.y < GROUND - 120); }

  // 2. fair warnings: every attack winds up first (a glint on the cards, a red aim line before the derringer)
  windUp(f: Foe, h: Hero) {
    const A = f as any; const p3 = this.phase3, p = f.phase;
    const opts: [string, number][] = [['fan', 3], ['shot', p3 ? 5 : 3], ['joker', 2], ['aces', 2]];
    if (p || p3) opts.push(['rain', 1.5], ['flush', 2.2]);
    const pick = () => { let r = Math.random() * opts.reduce((a, o) => a + o[1], 0); for (const o of opts) { r -= o[1]; if (r <= 0) return o[0]; } return 'fan'; };
    let k = pick(); if (k === A.last) k = pick(); A.last = k;
    A.tellKind = k; A.tell = A.tellMax = p3 ? 0.42 : 0.6;
    A.post = A.tell; A.pose = k === 'shot' ? 'aim' : k === 'rain' ? 'rain' : 'cards';
    if (k === 'shot') {
      const hs = this.g.heroes.filter((x) => x.alive && !x.out);
      const aimAt = (x: Hero) => ({ x: x.x, y: x.y - (x.pad.y > 0.5 && x.onGround ? 40 : 66) });
      A.aims = [aimAt(h)];
      if (p3) A.aims.push(hs.length > 1 ? aimAt(hs.find((x) => x !== h)!) : { x: h.x + h.vx * 0.4, y: h.y - 30 });
      sfx.aimHum();
    } else sfx.tell();
  }
  muzzle(f: Foe, i = 0) {
    if (this.phase3) return { x: f.x + f.face * 46, y: f.y - 80 + i * 8 };
    return { x: f.x + f.face * 62, y: f.y - 93 };
  }
  attack(f: Foe, h: Hero, k: string) {
    const g = this.g; const A = f as any; const p3 = this.phase3;
    A.post = 0.4; A.pose = k === 'shot' ? 'shot' : k === 'rain' ? 'rain' : 'cards';
    const hand = { x: f.x + f.face * 30, y: f.y - 80 };
    if (k === 'fan') {
      const n = p3 ? 7 : f.phase ? 6 : 5; const base = Math.atan2(h.y - 70 - hand.y, h.x - hand.x);
      for (let i = 0; i < n; i++) { const a = base + (i - (n - 1) / 2) * 0.16; g.bullets.push({ x: hand.x, y: hand.y, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, life: 2.5, dmg: 1, pierce: false, foe: true, kind: 'card', hit: new Set(), r: 9, t: 0 }); }
      sfx.cards();
    } else if (k === 'shot') {
      const aims: { x: number; y: number }[] = A.aims || [{ x: h.x, y: h.y - 66 }];
      aims.forEach((a, i) => {
        const fire = () => { if (f.dead || f.stun > 0) return; const m = this.muzzle(f, i); const ang = Math.atan2(a.y - m.y, a.x - m.x); g.bullets.push({ x: m.x, y: m.y, vx: Math.cos(ang) * 560, vy: Math.sin(ang) * 560, life: 2.2, dmg: 1, pierce: false, foe: true, kind: 'bullet', hit: new Set(), r: 6, t: 0 }); g.flashAt(m.x, m.y, Math.cos(ang), Math.sin(ang), 1); sfx.foeShot(); };
        fire(); this.after(0.16 + i * 0.05, fire);
      });
    } else if (k === 'rain') {
      g.msg('DEALER\'S CHOICE!', f.x, f.y - 150, '#ff6060', 1);
      const n = this.phase3 ? 9 : 7;
      for (let i = 0; i < n; i++) g.bullets.push({ x: g.camX + 60 + i * (VW - 120) / (n - 1) + rnd(-20, 20), y: -20 - i * 30, vx: rnd(-30, 30), vy: 260, life: 3, dmg: 1, pierce: false, foe: true, kind: 'card', hit: new Set(), r: 9, t: 0 });
      sfx.cards();
    } else if (k === 'joker') { // 5a. a giant joker that boomerangs back to his hand
      const D = clamp(Math.abs(h.x - f.x) + 160, 380, 680);
      const b: any = { x: hand.x, y: hand.y, vx: 0, vy: 0, life: 9, dmg: 1, pierce: true, foe: true, kind: 'joker', hit: new Set(), r: 22, t: 0 };
      b.ox = hand.x; b.oy = hand.y; b.dir = f.face; b.D = D; b.T = 1.8; b.dy = clamp(h.y - 60 - hand.y, -40, 160);
      g.bullets.push(b); sfx.swoosh(); sfx.cards();
    } else if (k === 'flush') { // 5b. a royal flush wall with a way through: duck under it, or jump the short one
      g.msg('ROYAL FLUSH!', f.x, f.y - 150, '#ffd36b', 1.2);
      const low = Math.random() < 0.5; const ys = low ? [-104, -144, -184, -224, -264] : [-64, -104, -144];
      const x = f.x + f.face * 50; const base = h.plat ? h.plat.y : GROUND; const ranks = ['10', 'J', 'Q', 'K', 'A'];
      ys.forEach((dy, i) => { const b: any = { x, y: base + dy, vx: f.face * 235, vy: 0, life: 6, dmg: 1, pierce: false, foe: true, kind: 'flush', hit: new Set(), r: 17, t: 0 }; b.rank = ranks[(i + (low ? 0 : 2)) % 5]; b.delay = i * 0.03; g.bullets.push(b); });
      g.msg(low ? 'DUCK!' : 'JUMP!', f.x + f.face * 120, base - 300, '#7affb0', 1);
      sfx.cards(); sfx.swoosh();
    } else if (k === 'aces') { // 5c. exploding aces
      const xs = [h.x - 130, h.x, h.x + 130];
      xs.forEach((tx, i) => {
        const T = 0.9 + i * 0.12; const ty = h.plat ? h.plat.y : GROUND; const sx = hand.x, sy = hand.y;
        const vx = (tx - sx) / T, vy = (ty - sy - 0.5 * G * 0.55 * T * T) / T;
        g.bullets.push({ x: sx, y: sy, vx, vy, life: 4, dmg: 1, pierce: false, foe: true, kind: 'ace', hit: new Set(), r: 10, t: 0, grav: G * 0.55, fuse: 1.35 + i * 0.12 });
      });
      g.msg('ACES HIGH!', f.x, f.y - 150, '#ff6060', 1); sfx.cards(); sfx.fuse();
    }
    f.cd = this.phase3 ? rnd(0.7, 1.1) : f.phase ? rnd(1.0, 1.5) : rnd(1.4, 2.0);
    // B3. after a big attack he has to stop and reload his derringers: a second and a half where every hit counts double
    if (k === 'shot' || k === 'rain' || k === 'flush' || k === 'aces') { A.reloadIn = k === 'shot' ? 0.35 : 0.45; }
  }
  reloading(f: Foe) { const A = f as any; return f === this.f && A.reload > 0 && f.state === 'act'; }
  startReload(f: Foe) {
    const g = this.g, A = f as any; A.reload = A.reloadMax = 1.5; A.tell = 0; A.post = 0; f.vx = 0; A.x2 = 0;
    // the spent brass tumbles out
    for (let i = 0; i < (this.phase3 ? 4 : 2); i++) g.parts.push({ x: f.x + f.face * 18, y: f.y - 78, vx: rnd(-90, 90) - f.face * 60, vy: rnd(-260, -160), life: 0.9, max: 0.9, kind: 'shell', s: 1, g: 1500, rot: rnd(0, 6), vr: rnd(-16, 16) });
    sfx.rack();
  }

  // ------------------------------------------------------------ 7 + 8 + 3 + 9: things that happen at health marks
  thresholds() {
    const g = this.g, f = this.f, k = f.hp / FOE.boss.hp;
    if (this.stage === 'fight' && k < 0.75 && !this.calls.has(75)) { this.calls.add(75); this.whistle(); this.after(0.5, () => g.life.callTrain()); }
    if (this.stage === 'fight' && k < 0.6 && !this.calls.has(50)) {
      this.calls.add(50); this.whistle();
      const depot = g.blds.find((b) => b.key === 'depot');
      for (const s of [['rifle', 'door', depot ? depot.x + depot.w / 2 : BOSS_X, 0.6], ['knife', 'L', 0, 1.2], ['bomb', 'R', 0, 1.8]] as [string, string, number, number][]) g.pending.push({ s, t: s[3], wave: -2 });
    }
    if (k < 0.25 && !this.phase3 && this.stage !== 'duel') this.lastStand();
    // his last bit of health: the quick draw settles it
    if (this.stage === 'chase' && this.carsDone && !this.duelDone && k <= DUEL_AT && this.duelWait <= 0 && f.onGround && f.stun <= 0 && f.state === 'act' && !(f as any).tell) this.startDuel();
    if (this.stage === 'fight' && k < 0.4 && !this.escaped && f.onGround && f.stun <= 0 && f.state === 'act' && g.life.train.state !== 'arrive') this.startEscape();
  }
  whistle() { const f = this.f; sfx.bossWhistle(); this.g.msg('BOYS! GET HIM!', f.x, f.y - 150, '#ff9a5a', 1.4); (f as any).post = 0.5; (f as any).pose = 'rain'; }
  // 8. his top hat is shot clean off, his coat's in tatters, two derringers and the band plays faster
  lastStand() {
    const g = this.g, f = this.f; this.phase3 = true; f.stun = 0.6; (f as any).tell = 0;
    this.hat = { x: f.x, y: f.y - 118, vx: -f.face * 140, vy: -520, rot: 0, vr: -f.face * 9, floor: f.plat ? f.plat.y : GROUND, landed: false, plat: f.plat };
    g.msg('NO MORE GAMES!', f.x, f.y - 160, '#ff4a3a', 1.6); g.shake = Math.max(g.shake, 8); g.freeze = Math.max(g.freeze, 0.12); g.spark(f.x, f.y - 110, 8);
    sfx.musicSpeed(1.2); sfx.ricochet();
    if (!this.chase) for (const s of [['rider', 'R', 0, 0.8], ['knife', 'L', 0, 1.6]] as [string, string, number, number][]) g.pending.push({ s, t: s[3], wave: -2 });
  }

  // ------------------------------------------------------------ 3. the quick-draw duel
  startDuel() {
    const g = this.g, f = this.f; this.stage = 'duel'; this.lock = true; this.st = 0;
    f.state = 'duel'; (f as any).tell = 0; (f as any).post = 0; (f as any).reload = 0; (f as any).reloadIn = 0; f.vx = 0;
    g.bullets = g.bullets.filter((b) => !b.foe);
    // on the train the showdown is staged on the last carriage: a quick cut, Gideon at one end, the heroes at the other
    if (this.chase) {
      const car = this.chase.cars[GAUNTLET], P = car.plat; this.fade = 1;
      for (const fo of g.foes) if (fo !== f && !fo.dead) g.hitFoe(fo, 99, undefined, 200);
      f.x = P.x0 + (P.x1 - P.x0) * 0.82; f.y = P.y; f.plat = P; f.onGround = true; f.vy = 0; f.face = -1;
      const hs = g.heroes.filter((h) => h.alive && !h.out);
      hs.forEach((h, i) => { h.x = P.x0 + (P.x1 - P.x0) * (hs.length > 1 ? 0.1 + i * 0.16 : 0.16); h.y = P.y; h.plat = P; h.onGround = true; h.vy = 0; h.swing = null; h.lasso = null; h.face = 1; });
      g.camX = clamp((P.x0 + P.x1) / 2 - VW / 2, this.chase.x0 - 40, this.chase.x1 - VW + 50);
    }
    this.duel = { t: 0, cue: DUEL_COUNT0 + 3 * DUEL_STEP, win: DUEL_WIN + (g.heroes.filter((h) => h.alive && !h.out).length > 1 ? 0.2 : 0), res: '', resT: 0, hero: null };
    this.countN = 0; this.countT = 0;
    for (const h of g.heroes) if (h.alive) { h.vx = 0; h.firing = 0; h.kneelL = false; if (h.state !== 'dead') h.state = 'normal'; }
    sfx.musicLevel(0.05, 0.5); sfx.swoosh();
  }
  duelFire(h: Hero) {
    const d = this.duel; if (!d || d.res) return;
    if (d.t < d.cue) { d.res = 'early'; d.hero = h; } else if (d.t < d.cue + d.win) { d.res = 'win'; d.hero = h; }
    if (d.res) this.duelResolve();
  }
  updDuel(dt: number) {
    const d = this.duel!, g = this.g, f = this.f; d.t += dt;
    const h = g.nearestHero(f.x, f.y);
    if (h) f.face = h.x > f.x ? 1 : -1;
    for (const x of g.heroes) if (x.alive && !d.res) x.face = f.x > x.x ? 1 : -1;
    // 3... 2... 1... DRAW!
    for (let n = 3; n >= 1; n--) { const at = DUEL_COUNT0 + (3 - n) * DUEL_STEP; if (!d.res && d.t >= at && d.t - dt < at) { this.countN = n; this.countT = DUEL_STEP; sfx.count(n); } }
    this.countT = Math.max(0, this.countT - dt); if (d.res || d.t >= d.cue) this.countN = 0;
    if (!d.res && d.t >= d.cue && d.t - dt < d.cue) { this.drawText = 'DRAW!'; this.drawT = 1.2; sfx.draw(); }
    if (!d.res && d.t >= d.cue + d.win) { d.res = 'slow'; d.hero = h; this.duelResolve(); }
    if (f.dead) { this.duel = null; return; } // won: the finish takes over
    if (d.res) {
      d.resT += dt;
      if (d.resT > 1.3) {
        this.stage = this.chase ? 'chase' : 'fight'; this.lock = false; this.duel = null; this.duelWait = 6;
        if (this.chase) this.g.msg('HE\'LL DRAW AGAIN...', f.x, f.y - 160, '#ff9a5a', 1.4);
        if (f.state === 'duel') { f.state = 'act'; f.cd = 1.2; (f as any).move = 1.5; }
        sfx.musicLevel(1, 0.4);
      }
    }
  }
  duelResolve() {
    const d = this.duel!, g = this.g, f = this.f, h = d.hero;
    if (!h) return;
    (f as any).duelShot = d.res !== 'win';
    if (d.res === 'win') {
      h.face = f.x > h.x ? 1 : -1; h.firing = 0.6;
      const mx = h.x + h.face * 34, my = h.y - 80;
      g.parts.push({ x: mx, y: my, vx: f.x - mx, vy: f.y - 70 - my, life: 0.25, max: 0.25, kind: 'tracer', s: 1 });
      g.flashAt(mx, my, h.face, 0, 2); sfx.longshot();
      g.msg('FASTEST GUN IN THE TERRITORY!', f.x, f.y - 170, '#ffd36b', 1.8); g.shake = 12; g.freeze = 0.2;
      h.score += 1000; g.msg('+$1,000', h.x, h.y - 140, '#ffe08a', 1.4);
      this.duelDone = true; f.state = 'act'; g.hitFoe(f, f.hp + 50, h, h.face * 200); // the finishing shot
    } else {
      const m = this.muzzle(f);
      g.parts.push({ x: m.x, y: m.y, vx: h.x - m.x, vy: h.y - 70 - m.y, life: 0.25, max: 0.25, kind: 'tracer', s: 1 });
      g.flashAt(m.x, m.y, f.face, 0, 1.6); sfx.rifle();
      h.inv = 0; if (h.state === 'dash' || h.state === 'roll' || h.state === 'slide') h.state = 'normal';
      g.hurtHero(h, f.x);
      g.msg(d.res === 'early' ? 'TOO EARLY!' : 'TOO SLOW!', h.x, h.y - 160, '#ff5a5a', 1.6);
    }
  }

  // ------------------------------------------------------------ 9. he escapes onto the departing train
  startEscape() {
    const g = this.g, f = this.f; this.escaped = true; this.stage = 'escape'; this.lock = true; this.st = 0;
    f.state = 'escape'; (f as any).tell = 0; (f as any).reload = 0; (f as any).reloadIn = 0; f.onGround = false; f.plat = null; f.vy = -980; f.vx = 420; f.face = 1;
    g.bullets = g.bullets.filter((b) => !b.foe);
    this.line = ESCAPE_LINE; this.lineN = ESCAPE_LINE.length; sfx.whistle(1); sfx.bossIntro();
  }
  updEscape(dt: number) {
    const t = this.st;
    if (t > 1.6) this.fade = Math.min(1, this.fade + dt * 2.2);
    if (this.fade >= 1 && !this.chase && !this.rodeDone) { this.line = ''; this.lineN = 0; this.ride = new Ride(this.g); this.stage = 'ride'; this.lock = false; this.st = 0; return; }
    if (this.fade >= 1 && !this.chase) { this.line = ''; this.lineN = 0; this.setupChase(); }
    if (this.chase && t > 2.4) { this.stage = 'chase'; this.lock = false; this.st = 0; this.g.banner = { text: 'THE 4:15 EXPRESS', sub: 'CATCH GIDEON BEFORE SILVER CREEK!', t: 2.6 }; }
  }
  updRide(dt: number) {
    const R = this.ride!; R.update(dt);
    if (!R.done) { this.fade = Math.max(0, this.fade - dt * 2); return; }
    this.fade = Math.min(1, this.fade + dt * 2.5);
    if (this.fade >= 1) { this.ride = null; this.rodeDone = true; this.g.foes = this.g.foes.filter((f) => f === this.f); this.setupChase(); this.stage = 'escape'; this.lock = true; this.st = 2.41; }
  }
  setupChase() {
    const g = this.g, f = this.f; const at = ART.atlas.train;
    const s = at ? 212 / at.frames[0][3] : 1; const X0 = 7400; let x = X0; const cars: ChaseCar[] = [];
    // six carriages of outlaws (passenger cars with windows, two boxcars), then Gideon's car, the tender and the engine
    // two of the six are civilian coaches (a green first-class coach and a navy dining car) full of passengers: don't shoot into the windows
    const ca = ART.atlas.coaches;
    for (const spec of [2, 'c0', 3, 2, 'c1', 3, 2, 1, 0] as (number | string)[]) {
      const civ = typeof spec === 'string' && ca ? Number(spec[1]) : -1; const fr = typeof spec === 'string' ? 2 : spec;
      if (civ >= 0) {
        const fw = ca!.frames[civ][2], fh = ca!.frames[civ][3]; const C = COACH[civ]; const top = GROUND - 2 - fh;
        const pax = C.wins.map(([c, w, y0, y1]) => ({ x0: x + fw * (c - w / 2), x1: x + fw * (c + w / 2), y0: top + fh * y0, y1: top + fh * y1, hit: 0, duck: 0, fear: 0, blind: 0, wait: 0, v: Math.floor(Math.random() * 6) }));
        cars.push({ frame: fr, x, w: fw, h: fh, civ, pax, plat: { x0: x + fw * C.roof[0], x1: x + fw * C.roof[1], y: GROUND - 2 - C.roof[2] } }); x += fw + 34; continue;
      }
      const fw = at ? at.frames[fr][2] * s : 420, fh = at ? at.frames[fr][3] * s : 190;
      const R = ROOF[fr] || [0.03, 0.97, fh - 8];
      cars.push({ frame: fr, x, w: fw, h: fh, civ: -1, pax: [], plat: { x0: x + fw * R[0], x1: x + fw * R[1], y: GROUND - 2 - R[2] * (fh / (at ? at.frames[fr][3] * s : fh)) } }); x += fw + 34;
    }
    this.chase = { cars, x0: X0, x1: x - 34, scroll: 0, speed: 300, spawnT: 3.5, riderT: 6, t: 0, gate: 0, lock: false, left: 0, gx: 0 };
    g.plats = cars.map((c) => c.plat); g.covers = []; g.ladders = []; g.hooks = [];
    g.life.train.state = 'done'; g.life.train.smoke = []; this.flood = null;
    g.foes = [f]; g.bullets = []; g.pickups = []; g.pending = [];
    g.camX = X0 - 40; g.xMax = this.chase.x1 + 10;
    const c0 = cars[0];
    g.heroes.forEach((h, i) => { h.x = c0.x + 90 + i * 80; h.y = c0.plat.y; h.plat = c0.plat; h.onGround = true; h.vx = 0; h.vy = 0; h.swing = null; h.lasso = null; h.ladder = null; if (h.alive) h.state = 'normal'; h.face = 1; });
    const c2 = cars[GAUNTLET]; f.state = 'act'; f.x = c2.x + c2.w * 0.74; f.y = c2.plat.y; f.plat = c2.plat; f.onGround = true; f.vx = 0; f.vy = 0; f.fade = 1; f.face = -1; f.cd = 1.6; (f as any).move = 2.5;
    this.hat = null;
  }
  // ------------------------------------------------------------ the carriage fight: each car holds the camera until its outlaws are down
  gauntletWave(i: number) {
    const C = this.chase!, g = this.g, car = C.cars[i];
    C.lock = true; C.gx = g.camX;
    // [kind, where, delay]: 'win' = leans out of a window below you, 'run' = climbs up ahead and charges, 'roof' = stands up ahead
    // 'walk' = walks in over the roofs from the cars ahead, 'climb' / 'back' = climbs up the side of the car ahead of you / behind you,
    // 'horse' = gallops up alongside and leaps onto the roof
    const W: [string, string, number][][] = [
      [['rifle', 'win', 0.4], ['knife', 'walk', 1.2], ['rifle', 'win', 2.2]],
      [['rifle', 'win', 0.3], ['knife', 'climb', 0.9], ['rifle', 'horse', 1.6], ['knife', 'walk', 2.6]],
      [['brute', 'walk', 0.4], ['knife', 'climb', 1.0], ['knife', 'walk', 2.4], ['rifle', 'horse', 3.2]],
      [['rifle', 'win', 0.3], ['rifle', 'win', 0.9], ['knife', 'walk', 1.5], ['rifle', 'horse', 2.2], ['rifle', 'win', 3.4]],
      [['rifle', 'win', 0.3], ['bomb', 'walk', 0.8], ['knife', 'climb', 1.4], ['rifle', 'win', 2.0], ['knife', 'back', 3.0], ['rifle', 'horse', 3.8]],
      [['brute', 'walk', 0.4], ['knife', 'climb', 0.9], ['rifle', 'horse', 1.6], ['knife', 'walk', 2.4], ['bomb', 'walk', 3.0]],
    ];
    const list = W[i] || W[0]; C.left = list.length;
    const used = new Set<number>();
    g.msg(i === 0 ? 'OUTLAWS ON THE TRAIN!' : 'CAR ' + (i + 1) + ' OF ' + GAUNTLET, g.camX + VW / 2, 150, '#ffd36b', 1.4);
    for (const [kind, where, t] of list) this.after(t, () => {
      C.left--; if (this.stage !== 'chase' || C.gate !== i + 1) return;
      const fo = new Foe(kind, 0, car.plat.y); (fo as any).gate = i;
      const lo = Math.max(car.plat.x0 + 30, g.camX + 60), hi = Math.min(car.plat.x1 - 30, g.camX + VW - 60);
      const hx = Math.max(...g.heroes.filter((h) => h.alive && !h.out).map((h) => h.x), g.camX + 200);
      if (where === 'win' && car.frame === 2 && car.civ < 0) {
        // pick a window away from the heroes (so they have to aim down to hit him)
        const opts = WINS.map((k, j) => [j, car.x + car.w * k] as [number, number]).filter(([j, wx]) => !used.has(j) && wx > g.camX + 40 && wx < g.camX + VW - 40);
        opts.sort((a, b) => Math.abs(b[1] - hx) - Math.abs(a[1] - hx));
        const pick = opts.find(([, wx]) => Math.abs(wx - hx) > 110) || opts[0];
        if (pick) {
          used.add(pick[0]); const sill = GROUND - 89;
          fo.scale = 0.66; fo.x = pick[1]; fo.y = sill + 22; fo.fixed = true; fo.state = 'window'; fo.popY = 60; fo.onGround = true; (fo as any).clipY = sill; fo.cd = rnd(0.9, 1.4);
          fo.face = hx > fo.x ? 1 : -1; (fo as any).car = car; (fo as any).jumpOut = Math.random() < 0.55 ? rnd(2.2, 3.8) : 0; g.foes.push(fo); sfx.glass(); return;
        }
      }
      fo.fixed = kind !== 'knife' && kind !== 'brute'; fo.standX = rnd(200, 320);
      if (kind === 'knife') fo.cd = 0.6; // runners charge straight away
      this.enter(fo, where, car, lo, hi, hx);
    });
  }
  // how an outlaw gets onto the train: no popping out of thin air
  enter(fo: Foe, where: string, car: ChaseCar, lo: number, hi: number, hx: number) {
    const g = this.g, C = this.chase!, A = fo as any, P = car.plat;
    const tx = clamp(Math.max(hx + 240, (lo + hi) / 2), lo, hi);
    fo.fade = 1; fo.face = hx > tx ? 1 : -1;
    if (where === 'horse' && ART.atlas.boarders && fo.kind === 'rifle') {
      // gallops up alongside from behind, stands on the saddle, leaps up onto the roof
      fo.state = 'mount'; fo.x = g.camX - 110; fo.y = GROUND; fo.plat = null; fo.onGround = true; A.tx = tx; A.tp = P; A.horse = 1; fo.face = 1;
      g.foes.push(fo); return;
    }
    if ((where === 'climb' || where === 'back') && ART.atlas.boarders && (fo.kind === 'rifle' || fo.kind === 'knife')) {
      // hauls himself up the side of the car onto the roof
      fo.x = where === 'back' ? clamp(P.x0 + 40, lo, hi) : clamp(Math.max(hx + 200, hi - 60), lo, hi); fo.y = P.y; fo.plat = P; fo.onGround = true;
      fo.state = 'climbup'; A.cy = 120; A.clipY = P.y + 3; fo.face = hx > fo.x ? 1 : -1; g.foes.push(fo); return;
    }
    // walks in from the right along the roofs of the cars ahead, hopping the gaps
    const x = g.camX + VW + 50;
    let Q = C.cars.find((c) => !c.gone && x >= c.plat.x0 && x <= c.plat.x1)?.plat;
    if (!Q) { const nx = C.cars.filter((c) => !c.gone && c.plat.x0 > x).sort((a, b) => a.plat.x0 - b.plat.x0)[0]; Q = nx ? nx.plat : undefined; }
    if (!Q) Q = C.cars.filter((c) => !c.gone && c.plat.x1 < x).sort((a, b) => b.plat.x1 - a.plat.x1)[0]?.plat;
    if (!Q) { fo.x = hi; fo.y = P.y; fo.plat = P; fo.state = 'act'; g.foes.push(fo); return; }
    fo.x = clamp(x, Q.x0 + 12, Q.x1 - 12); fo.y = Q.y; fo.plat = Q; fo.onGround = true; fo.state = 'walkin'; fo.face = -1;
    A.tx = fo.kind === 'knife' ? Math.max(tx, hi - 80) : tx; A.tp = P;
    g.foes.push(fo);
  }
  updEntrances(dt: number) {
    const g = this.g;
    for (const L of this.loose) L.t += dt;
    this.loose = this.loose.filter((L) => (L.x += -170 * dt) > g.camX - 260 && L.t < 8);
    for (const fo of g.foes) {
      const A = fo as any;
      // shot off his horse: the horse runs on without him
      if (A.horse && fo.dead) { A.horse = 0; this.loose.push({ x: fo.x, t: 0 }); }
      // some of the window shooters climb out and come up onto the roof
      if (A.jumpOut && fo.state === 'act' && A.clipY !== undefined && !fo.dead && fo.stun <= 0 && fo.st > A.jumpOut && A.car && !A.car.gone) {
        A.jumpOut = 0; delete A.clipY; fo.popY = 0; fo.state = 'winout'; fo.st = 0; A.wo = 0; A.y0 = fo.y; A.tp = A.car.plat; sfx.glass();
        for (let i = 0; i < 8; i++) g.parts.push({ x: fo.x + rnd(-20, 20), y: fo.y - 40, vx: rnd(-160, 160), vy: -rnd(100, 300), life: 0.7, max: 0.7, kind: 'glass', s: rnd(3, 6), rot: rnd(0, 6), vr: rnd(-8, 8), g: 1200 });
      }
    }
  }
  // the roof of the next car back (to the left) from this one
  roofLeftOf(P: Plat): Plat | null {
    const C = this.chase!; let best: Plat | null = null;
    for (const c of C.cars) if (!c.gone && c.plat.x1 < P.x0 && (!best || c.plat.x1 > best.x1)) best = c.plat;
    return best;
  }
  // entrance moves, run before the usual outlaw AI (game.updFoe); true = handled this frame
  entrance(f: Foe, dt: number): boolean {
    const A = f as any, g = this.g, GR = 1900;
    switch (f.state) {
      case 'mount': {
        f.face = 1; const d = A.tx - f.x; f.vx = Math.sign(d) * Math.min(360, Math.abs(d) * 3 + 40); f.x += f.vx * dt; f.y = GROUND; f.plat = null; f.onGround = true;
        if (Math.random() < 0.35) g.dust(f.x - 50, GROUND);
        if (Math.abs(d) < 14 && f.st > 0.5) { f.state = 'mstand'; f.st = 0; f.vx = 0; }
        return true;
      }
      case 'mstand':
        f.x += (A.tx - f.x) * Math.min(1, dt * 6);
        if (f.st > 0.45) { const P = A.tp as Plat; f.state = 'leap'; f.st = 0; f.vy = -Math.sqrt(2 * GR * (GROUND - P.y + 70)); f.vx = 30; f.onGround = false; A.horse = 0; this.loose.push({ x: f.x, t: 0 }); sfx.jump(); sfx.swoosh(); }
        return true;
      case 'leap': {
        const P = A.tp as Plat; f.vy += GR * dt; f.x += f.vx * dt; f.y += f.vy * dt;
        if (f.vy > 0 && f.y >= P.y) { f.y = P.y; f.vy = 0; f.vx = 0; f.x = clamp(f.x, P.x0 + 12, P.x1 - 12); f.plat = P; f.onGround = true; f.state = 'act'; f.st = 0; g.dust(f.x, f.y); sfx.land(); }
        return true;
      }
      case 'climbup':
        f.vx = 0; A.cy = Math.max(0, A.cy - 230 * dt);
        if (A.cy <= 0 && f.st > 0.62) { delete A.clipY; f.state = 'act'; f.st = 0; g.dust(f.x, f.y); sfx.land(); }
        return true;
      case 'walkin': {
        f.vx = -150; f.face = -1; f.x += f.vx * dt;
        if (f.x <= A.tx && f.plat === A.tp) { f.vx = 0; f.state = 'act'; f.st = 0; return true; }
        if (f.plat && f.x < f.plat.x0 + 10) {
          const P = this.roofLeftOf(f.plat);
          if (P && f.plat !== A.tp) { f.state = 'hop'; A.hopP = P; f.vy = -560; f.vx = -240; f.onGround = false; sfx.jump(); }
          else { f.x = f.plat.x0 + 10; f.vx = 0; f.state = 'act'; f.st = 0; }
        }
        return true;
      }
      case 'hop': {
        const P = A.hopP as Plat; f.vy += GR * dt; f.x += f.vx * dt; f.y += f.vy * dt;
        if (f.vy > 0 && f.y >= P.y) { f.y = P.y; f.vy = 0; f.x = Math.min(f.x, P.x1 - 10); f.plat = P; f.onGround = true; f.state = 'walkin'; g.dust(f.x, f.y); sfx.land(); }
        return true;
      }
      case 'winout': {
        // climbs out of the window and up onto the roof to fight
        A.wo = (A.wo || 0) + dt; const P = A.tp as Plat; const k = Math.min(1, A.wo / 0.6);
        f.scale = 0.66 + 0.34 * k; f.y = A.y0 + (P.y - A.y0) * (1 - (1 - k) * (1 - k)) - Math.sin(k * Math.PI) * 30;
        if (k >= 1) { f.y = P.y; f.plat = P; f.onGround = true; f.state = 'act'; f.st = 0; f.scale = 1; f.fixed = true; f.standX = rnd(200, 320); g.dust(f.x, f.y); sfx.land(); }
        return true;
      }
    }
    return false;
  }
  updGauntlet() {
    const C = this.chase!, g = this.g;
    const act = g.heroes.filter((h) => h.alive && !h.out); if (!act.length) return;
    const lead = Math.max(...act.map((h) => h.x));
    if (C.lock) {
      const alive = g.foes.some((fo) => !fo.dead && fo.state !== 'gone' && (fo as any).gate === C.gate - 1);
      if (!alive && C.left <= 0) {
        C.lock = false;
        if ((C.gate === 3 || C.gate === GAUNTLET) && this.cutAt < C.gate) this.startCut(C.gate);
        else { sfx.chime('menuOk'); g.msg(C.gate >= GAUNTLET ? 'GIDEON\'S CAR AHEAD!' : 'GO! >>', g.camX + VW - 150, 200, '#ffd36b', 1.6); }
      }
      return;
    }
    if ((this.f as any).cut) return; // wait for Gideon to clear off before the next car's outlaws
    if (C.gate < GAUNTLET) {
      if (C.t > 2.2 && lead > C.cars[C.gate].x + (C.gate ? 70 : 150)) { C.gate++; this.gauntletWave(C.gate - 1); }
      return;
    }
    // all six cleared: Gideon makes his stand on the last carriages
    const f = this.f;
    const car = C.cars[GAUNTLET];
    if (lead > car.plat.x0 + 30) this.startLastStop();
  }
  // ------------------------------------------------------------ caught up: Gideon's speech on the last carriage
  startLastStop() {
    const g = this.g, f = this.f, C = this.chase!, car = C.cars[GAUNTLET], P = car.plat;
    this.stage = 'laststop'; this.lock = true; this.st = 0; this.line = LAST_LINE; this.lineN = 0; this.lineT = 0;
    C.lock = true; C.gx = clamp((P.x0 + P.x1) / 2 - VW / 2, C.x0 - 40, C.x1 - VW + 50);
    for (const fo of g.foes) if (fo !== f && !fo.dead) g.hitFoe(fo, 99, undefined, 200);
    g.bullets = g.bullets.filter((b) => !b.foe);
    f.state = 'intro'; f.fade = 1; f.x = P.x0 + (P.x1 - P.x0) * 0.8; f.y = P.y; f.plat = P; f.onGround = true; f.vx = 0; f.vy = 0; f.face = -1; (f as any).tell = 0; (f as any).post = 0; (f as any).reload = 0; (f as any).reloadIn = 0;
    for (const h of g.heroes) if (h.alive && !h.out) { h.vx = 0; if (h.state !== 'dead' && h.state !== 'downed') h.state = 'normal'; h.swing = null; h.lasso = null; h.face = 1; }
    for (const h of g.heroes) if (h.plat && C.cars.indexOf(C.cars.find((c) => c.plat === h.plat)!) < this.cutAt) { h.x = P.x0 + 50; h.y = P.y; h.plat = P; h.onGround = true; h.vy = 0; }
    sfx.musicLevel(0.12, 0.6); sfx.bossWhistle();
  }
  updLastStop(dt: number) {
    const g = this.g, f = this.f, C = this.chase!, t = this.st;
    g.camX += (C.gx - g.camX) * Math.min(1, dt * 4);
    // walk the heroes on to the roof so nobody is left between cars
    const P = C.cars[GAUNTLET].plat;
    for (const h of g.heroes) if (h.alive && !h.out && h.onGround && h.x < P.x0 + 60) { h.x = Math.min(P.x0 + 60, h.x + 220 * dt); if (h.plat !== P && h.x >= P.x0 + 4) { h.plat = P; h.y = P.y; } }
    // caught up: he gets his second wind, back to full health (the bar fills during his speech)
    if (t > 0.4 && f.hp < FOE.boss.hp) {
      if (!(f as any).wind) { (f as any).wind = 1; g.msg('SECOND WIND!', f.x, f.y - 170, '#ff9a5a', 1.8); }
      f.hp = Math.min(FOE.boss.hp, f.hp + FOE.boss.hp * dt / 1.3);
    }
    if (t > 0.6) {
      if (!this.lineT) sfx.bossIntro();
      this.lineT += dt; const n = Math.min(this.line.length, Math.floor(this.lineT * TYPE_RATE));
      if (n > this.lineN && n % 3 === 0) sfx.blip(); this.lineN = n;
    }
    // any button hurries him along once the line is out
    const said = 0.6 + this.line.length / TYPE_RATE;
    if (t <= said + 0.3) this.skipReq = false;
    const skip = this.skipReq;
    if (t > said + 1.4 || skip) {
      this.line = ''; this.lineN = 0; this.lineT = 0;
      this.carsDone = true; this.stage = 'chase'; this.lock = false; this.st = 0; f.hp = FOE.boss.hp;
      f.state = 'act'; f.st = 0; f.cd = 1.0; (f as any).move = 2.2;
      g.banner = { text: 'LAST STOP', sub: 'GIDEON MAKES HIS STAND', t: 2.2 }; sfx.draw(); sfx.musicLevel(1, 0.05);
    }
  }
  // ------------------------------------------------------------ B1. uncoupling: Gideon doubles back along the roofs and shoots the coupling ahead of you
  coupling(cut: number) { const b = this.chase!.cars[cut - 1]; return { x: b.x + b.w + 17, y: GROUND - 29 }; }
  startCut(cut: number) {
    const g = this.g, f = this.f, C = this.chase!, A = f as any; const car = C.cars[cut], P = car.plat;
    const cp = this.coupling(cut);
    this.cutCam = clamp(cp.x - VW * 0.42, g.camX, C.x1 - VW + 50);
    const tx = clamp(cp.x + 230, P.x0 + 40, Math.min(P.x1 - 40, this.cutCam + VW - 70));
    const onScreen = f.x < this.cutCam + VW - 30 && f.x > this.cutCam + 30;
    const sx = onScreen ? f.x : this.cutCam + VW + 90, sy = onScreen ? f.y : P.y - 60;
    A.cut = { ph: 'in', t: 0, cut, sx, sy, tx, ty: P.y, T: onScreen ? 0.5 : 0.6 };
    A.tell = 0; A.post = 0; f.plat = null; f.onGround = false; f.vx = 0; f.vy = 0;
    sfx.jump(); sfx.bossWhistle();
  }
  arc(f: Foe, k: number, x0: number, y0: number, x1: number, y1: number, H: number) {
    const e = clamp(k, 0, 1); const py = f.y;
    f.x = x0 + (x1 - x0) * e; f.y = y0 + (y1 - y0) * e - H * 4 * e * (1 - e); f.vy = (f.y - py) * 60;
    f.face = x1 >= x0 ? 1 : -1;
  }
  updCut(f: Foe, dt: number) {
    const g = this.g, C = this.chase!, A = f as any, S = A.cut;
    if (!C) { A.cut = null; return; }
    S.t += dt; const car = C.cars[S.cut], P = car.plat, cp = this.coupling(S.cut);
    if (S.ph === 'in' || S.ph === 'aim') g.camX += Math.max(0, this.cutCam - g.camX) * Math.min(1, dt * 3);
    if (S.ph === 'in') {
      f.onGround = false; this.arc(f, S.t / S.T, S.sx, S.sy, S.tx, S.ty, 130);
      if (S.t >= S.T) {
        f.x = S.tx; f.y = P.y; f.plat = P; f.onGround = true; f.vy = 0; f.face = -1; g.dust(f.x, f.y);
        S.ph = 'aim'; S.t = 0; A.tell = A.tellMax = 1.0; A.tellKind = 'couple'; A.aims = [{ x: cp.x, y: cp.y }]; A.post = 1.0; A.pose = 'aim';
        g.msg('HE\'S CUTTING THE CARS LOOSE!', f.x, f.y - 160, '#ff6a5a', 1.4); sfx.aimHum();
      }
    } else if (S.ph === 'aim') {
      f.face = cp.x > f.x ? 1 : -1; A.tell -= dt; A.post = Math.max(A.post, 0.2);
      if (A.tell <= 0) {
        A.tell = 0; A.post = 0.5; A.pose = 'shot';
        const m = this.muzzle(f);
        g.parts.push({ x: m.x, y: m.y, vx: cp.x - m.x, vy: cp.y - m.y, life: 0.25, max: 0.25, kind: 'tracer', s: 1 });
        g.flashAt(m.x, m.y, Math.sign(cp.x - m.x), 0.4, 1.4); sfx.rifle(); sfx.ricochet(); sfx.knock();
        g.spark(cp.x, cp.y, 12); g.shake = Math.max(g.shake, 9);
        for (let i = 0; i < 6; i++) g.parts.push({ x: cp.x, y: cp.y, vx: rnd(-160, 160), vy: rnd(-320, -80), life: 0.7, max: 0.7, kind: 'chip', s: rnd(2, 4), g: 1300, rot: rnd(0, 6), vr: rnd(-12, 12) });
        this.cutAt = S.cut; this.drift = { cut: S.cut, v: 10, t: 0 };
        g.msg('JUMP FOR IT!', cp.x, P.y - 110, '#7affb0', 1.8);
        S.ph = 'wait'; S.t = 0;
      }
    } else if (S.ph === 'wait') {
      if (S.t > 0.7) {
        // back to his own car: a hop if it's near, otherwise off the top of the screen and down out of sight
        const c6 = C.cars[GAUNTLET], hx = c6.x + c6.w * 0.74;
        S.ph = 'out'; S.t = 0; S.sx = f.x; S.sy = f.y; f.plat = null; f.onGround = false; sfx.jump();
        if (Math.abs(hx - f.x) < 700) { S.tx = hx; S.ty = c6.plat.y; S.T = 0.6; S.home = true; } else { S.tx = g.camX + VW + 140; S.ty = f.y - 120; S.T = 0.55; S.home = false; }
      }
    } else if (S.ph === 'out') {
      this.arc(f, S.t / S.T, S.sx, S.sy, S.tx, S.ty, 150);
      if (S.t >= S.T) {
        const c6 = C.cars[GAUNTLET];
        if (!S.home) f.x = c6.x + c6.w * 0.74;
        f.y = c6.plat.y; f.plat = c6.plat; f.onGround = true; f.vy = 0; f.vx = 0; f.face = -1; A.cut = null; A.move = 2; f.cd = 1;
        if (S.home) g.dust(f.x, f.y);
      }
    }
  }
  updDrift(dt: number) {
    const D = this.drift!, C = this.chase, g = this.g; if (!C) { this.drift = null; return; }
    D.t += dt; D.v += (D.t < 1.5 ? 30 : D.t < 3 ? 120 : 420) * dt; const dx = D.v * dt;
    const det = C.cars.slice(0, D.cut).filter((c) => !c.gone); const plats = new Set(det.map((c) => c.plat));
    for (const c of det) { c.x -= dx; c.plat.x0 -= dx; c.plat.x1 -= dx; for (const p of c.pax) { p.x0 -= dx; p.x1 -= dx; } }
    for (const h of g.heroes) if (h.plat && plats.has(h.plat)) h.x -= dx;
    for (const fo of g.foes) if (fo !== this.f && ((fo.plat && plats.has(fo.plat)) || (fo.state === 'window' && det.some((c) => fo.x > c.x && fo.x < c.x + c.w + dx)))) fo.x -= dx;
    for (const p of g.pickups) if (p.y < GROUND - 40 && det.some((c) => p.x > c.plat.x0 - 2 && p.x < c.plat.x1 + dx + 2)) p.x -= dx;
    if (this.hat && this.hat.plat && plats.has(this.hat.plat)) this.hat.x -= dx;
    const front = C.cars[D.cut].plat, back = C.cars[D.cut - 1];
    // too far to jump: whoever's still on it is left behind (a heart lighter) and climbs back aboard
    if (front.x0 - back.plat.x1 > 470) for (const h of g.heroes) {
      if (h.out || !h.plat || !plats.has(h.plat)) continue;
      h.plat = null; h.onGround = false; h.x = front.x0 + 50; h.y = front.y - 170; h.vy = -60; h.vx = 0;
      if (h.alive) { g.msg('LEFT BEHIND!', h.x, h.y - 40, '#ff9a5a', 1.4); if (h.inv <= 0 && !g.god) g.hurtHero(h, h.x - 1); }
    }
    // gone for good once it's well behind
    if (back.x + back.w < g.camX - 500 && !g.heroes.some((h) => h.plat && plats.has(h.plat))) {
      for (const c of det) c.gone = true; g.plats = g.plats.filter((p) => !plats.has(p)); this.drift = null;
    }
  }
  // a shot into a civilian coach's window hits a passenger
  paxHit(b: { x: number; y: number; vx: number; owner?: Hero; kind: string }, ox: number): boolean {
    const g = this.g;
    for (const c of this.chase!.cars) {
      if (c.civ < 0 || b.x < c.x - 20 || b.x > c.x + c.w + 20) continue;
      for (const p of c.pax) {
        if (p.hit > 0 || p.blind > 0.85 || b.y < p.y0 || b.y > p.y1 || Math.max(ox, b.x) < p.x0 || Math.min(ox, b.x) > p.x1) continue;
        p.hit = 1; p.duck = 0; p.fear = 1; const who = b.owner;
        if (who) { who.score = Math.max(0, who.score - 500); who.combo = 0; }
        g.x.stats.folk++;
        g.msg('-$500  INNOCENT!', (p.x0 + p.x1) / 2, p.y0 - 16, '#ff6a6a', 1.3); sfx.glass(); sfx.civHurt(Math.floor(Math.random() * 3));
        for (let i = 0; i < 10; i++) g.parts.push({ x: b.x, y: b.y, vx: rnd(-160, 160), vy: rnd(-200, 40), life: rnd(0.5, 0.8), max: 0.8, kind: 'glass', s: rnd(2, 4), g: 1500, rot: rnd(0, 6), vr: rnd(-14, 14) });
        return true;
      }
    }
    return false;
  }
  // passengers duck below the sill when outlaws are shooting nearby
  updPax(dt: number) {
    const g = this.g;
    for (const c of this.chase!.cars) {
      if (c.civ < 0 || c.x > g.camX + VW + 100 || c.x + c.w < g.camX - 100) continue;
      // gunfire near the car: the passengers panic, then one by one pull the blinds down (a drawn blind stops the $500 risk)
      const danger = g.bullets.some((b) => b.x > c.x - 160 && b.x < c.x + c.w + 160 && b.y > c.plat.y - 200 && b.y < GROUND)
        || g.foes.some((f) => !f.dead && f.kind !== 'boss' && f.x > c.x - 60 && f.x < c.x + c.w + 60 && f.state !== 'gone');
      for (const p of c.pax) {
        if (p.hit > 0) { p.hit = Math.min(9, p.hit + dt); continue; }
        if (danger && p.fear <= 0) { p.fear = 0.01; p.wait = rnd(0.35, 1.3); if (Math.random() < 0.35) sfx.civHurt(Math.floor(Math.random() * 3)); }
        if (p.fear > 0) { p.fear = Math.min(1, p.fear + dt * 4); p.wait -= dt; if (p.wait <= 0) p.blind = Math.min(1, p.blind + dt * 3.2); }
        p.duck = 0;
      }
    }
  }
  carAt(x: number) { return this.chase?.cars.slice(this.cutAt).find((c) => x >= c.x - 17 && x <= c.x + c.w + 17); }
  updChase(dt: number) {
    const C = this.chase!, g = this.g; C.t += dt;
    if (!this.run || this.run.ph === 'wait' || this.run.ph === 'go' || this.run.ph === 'qte' || this.run.ph === 'late') C.speed = Math.min(950, C.speed + 260 * dt);
    C.scroll += C.speed * dt; this.updPax(dt);
    this.fade = Math.max(0, this.fade - dt * 2);
    // falling between the cars puts you back on a roof, a heart lighter
    for (const h of g.heroes) {
      if (!h.alive || h.out) continue;
      if (h.onGround && !h.plat && h.state !== 'dead') {
        const on = C.cars.slice(this.cutAt);
        let c = this.carAt(h.x) || on.reduce((a, b) => (Math.abs(b.x + b.w / 2 - h.x) < Math.abs(a.x + a.w / 2 - h.x) ? b : a));
        if (!(h.x >= c.plat.x0 && h.x <= c.plat.x1)) c = on.reduce((a, b) => (Math.abs(b.x + b.w / 2 - h.x) < Math.abs(a.x + a.w / 2 - h.x) ? b : a));
        h.x = clamp(h.x, c.plat.x0 + 24, c.plat.x1 - 24); h.y = c.plat.y - 120; h.vy = -200; h.onGround = false; h.plat = null;
        if (h.inv <= 0 && !g.god) { g.msg('WATCH YOUR STEP!', h.x, h.y - 80, '#ff9a5a', 1.2); g.hurtHero(h, h.x - h.face); }
      }
    }
    for (const fo of g.foes) if (fo !== this.f && !fo.dead && fo.kind !== 'rider' && fo.state !== 'mount' && fo.state !== 'mstand' && fo.onGround && !fo.plat && fo.y >= GROUND - 1) fo.state = 'gone';
    this.updEntrances(dt);
    if (this.stage !== 'chase' || this.f.dead) return;
    if (!this.carsDone) { this.updGauntlet(); this.smoke(dt); return; }
    // henchmen jump down onto the roofs; riders gallop alongside and shoot up
    const alive = g.foes.filter((x) => !x.dead && x !== this.f).length;
    C.spawnT -= dt; C.riderT -= dt;
    if (C.spawnT <= 0 && alive < 3) {
      C.spawnT = rnd(5, 7.5);
      const vis = [C.cars[GAUNTLET]];
      const c = vis[Math.floor(Math.random() * vis.length)];
      if (c) {
        const kind = Math.random() < 0.5 ? 'rifle' : 'knife'; const fo = new Foe(kind, 0, c.plat.y); fo.fixed = kind !== 'knife'; fo.standX = rnd(200, 340);
        const lo = Math.max(c.plat.x0 + 30, g.camX + 60), hi = Math.min(c.plat.x1 - 30, g.camX + VW - 60);
        const hx = Math.max(...g.heroes.filter((h) => h.alive && !h.out).map((h) => h.x), g.camX + 200);
        const ways = kind === 'rifle' ? ['horse', 'climb', 'walk'] : ['climb', 'walk', 'back'];
        this.enter(fo, ways[Math.floor(Math.random() * ways.length)], c, lo, hi, hx);
      }
    }
    if (C.riderT <= 0 && alive < 3 && ART.atlas.rider) {
      C.riderT = rnd(8, 11);
      const fo = new Foe('rider', g.camX - 60, GROUND); fo.state = 'ride'; fo.vx = 360; fo.face = 1; g.foes.push(fo);
    }
    this.smoke(dt);
  }
  smoke(_dt: number) {
    const C = this.chase!, g = this.g;
    // smoke streams back from the stack
    const loco = C.cars[C.cars.length - 1];
    if (Math.random() < 0.6) g.parts.push({ x: loco.x + loco.w * 0.76, y: GROUND - loco.h + 4, vx: -C.speed * 0.35 + rnd(-30, 30), vy: rnd(-70, -30), life: rnd(1, 1.6), max: 1.6, kind: 'smoke', s: rnd(12, 20), col: '#d8ccd0' });
    if (Math.random() < 0.08) sfx.chuff(0.35);
  }

  // ------------------------------------------------------------ 6. the breakable arena: water tower and depot bell
  // hero shots hit the tower's legs and the bell (returns true if the shot is used up)
  bullet(b: { x: number; y: number; vx: number; foe: boolean; owner?: Hero; kind: string }, ox: number, oy: number): boolean {
    if (b.foe) return false;
    if (this.chase && this.paxHit(b, ox)) return true;
    const T = this.tower, g = this.g;
    if (T && T.state === 'up' && this.stage !== 'intro') {
      const B = T.b; const legs: [number, number][] = [[B.x + B.w * 0.05, B.x + B.w * 0.27], [B.x + B.w * 0.6, B.x + B.w * 0.83]];
      const y0 = GROUND - B.h * 0.56;
      for (let i = 0; i < 2; i++) {
        const [x0, x1] = legs[i];
        if (b.y > y0 && b.y < GROUND - 2 && ((b.x >= x0 && b.x <= x1) || (ox < x0 && b.x > x1) || (ox > x1 && b.x < x0))) {
          T.legs[i]--; T.jig = 0.2; g.spark(clamp(b.x, x0, x1), b.y, 3);
          for (let k = 0; k < 3; k++) g.parts.push({ x: clamp(b.x, x0, x1), y: b.y, vx: rnd(-160, 160), vy: rnd(-260, -60), life: 0.6, max: 0.6, kind: 'chip', s: rnd(2, 4), g: 1200, rot: rnd(0, 6), vr: rnd(-12, 12) });
          sfx.wood(false);
          if (T.legs[i] === 3) { sfx.creakBig(); g.msg('IT\'S GIVING WAY!', B.x + B.w / 2, GROUND - B.h - 10, '#7ad6ff', 1.2); }
          if (T.legs[i] <= 0) this.towerFall(b.owner);
          return true;
        }
      }
    }
    const L = this.bell;
    if (L && Math.hypot(b.x - L.x, b.y - (L.y + 30)) < 22) {
      L.av += Math.sign(b.vx || 1) * 5; L.hitT = 0.2; sfx.bell(); g.spark(b.x, b.y, 3);
      const f = this.f;
      if (L.cd <= 0 && !f.dead && f.state === 'act' && this.stage !== 'intro') {
        L.cd = 8; f.stun = 1.6; (f as any).tell = 0; f.flash = 0.12;
        g.msg('DING! GIDEON\'S DAZED', f.x, f.y - 160, '#ffd36b', 1.4); if (b.owner) b.owner.score += 200;
      }
      return true;
    }
    return false;
  }
  towerFall(by?: Hero) {
    const T = this.tower!, g = this.g; T.state = 'fall'; T.av = -0.25; T.b.hidden = true;
    const tp = this.towerPlat(); if (tp) { g.plats = g.plats.filter((p) => p !== tp); for (const h of g.heroes) if (h.plat === tp) { h.plat = null; h.onGround = false; } if (this.f.plat === tp) { this.f.plat = null; this.f.onGround = false; (this.f as any).toPlat = null; } }
    g.ladders = g.ladders.filter((l) => !(l.x >= T.b.x && l.x <= T.b.x + T.b.w));
    sfx.creakBig(); g.msg('TIMBER!', T.b.x + T.b.w / 2, GROUND - T.b.h, '#7ad6ff', 1.4); if (by) by.score += 500;
  }
  updTower(dt: number) {
    const T = this.tower; if (!T) return; T.jig = Math.max(0, T.jig - dt);
    if (T.state !== 'fall') return;
    T.av -= 2.6 * dt; T.ang += T.av * dt;
    if (T.ang < -0.55 && !T.burst) { // the tank bursts
      T.burst = true; const g = this.g;
      // no wave down the street (Philip, 29 Nov): the burst tank just stuns Gideon
      const f = this.f; if (!f.dead && f.state === 'act') { g.hitFoe(f, 6, undefined, 0); f.stun = Math.max(f.stun, 2.6); (f as any).tell = 0; f.flash = 0.12; g.msg('SOAKED!', f.x, f.y - 160, '#7ad6ff', 1.4); }
      sfx.splash(); g.shake = 14;
      for (let i = 0; i < 24; i++) g.parts.push({ x: T.b.x + rnd(-120, 40), y: GROUND - rnd(150, 300), vx: rnd(-420, 120), vy: rnd(-300, 60), life: rnd(0.7, 1.3), max: 1.3, kind: 'drop', s: rnd(3, 7), g: 1100 });
      for (let i = 0; i < 12; i++) g.parts.push({ x: T.b.x + rnd(-60, 80), y: GROUND - rnd(60, 280), vx: rnd(-300, 200), vy: rnd(-420, -100), life: rnd(0.7, 1.1), max: 1.1, kind: 'plank', s: rnd(6, 12), g: 1300, rot: rnd(0, 6), vr: rnd(-12, 12) });
    }
    if (T.ang <= -1.5) { T.ang = -1.5; T.state = 'down'; this.g.shake = Math.max(this.g.shake, 10); sfx.wood(true); }
  }
  updFlood(dt: number) {
    const F = this.flood; if (!F) return; const g = this.g;
    F.t += dt; F.x += F.v * dt; if (F.x < g.camX - 200) F.v = 0;
    F.level = F.t < 1.4 ? 1 : Math.max(0, 1 - (F.t - 1.4) / 3);
    if (F.level <= 0) { this.flood = null; return; }
    if (Math.random() < 0.7 && F.v) g.parts.push({ x: F.x + rnd(-10, 30), y: GROUND - rnd(10, 60), vx: rnd(-260, 0), vy: rnd(-320, -120), life: 0.6, max: 0.6, kind: 'drop', s: rnd(3, 6), g: 1200 });
    // the wave knocks everyone on the street off their feet
    const front = (x: number) => F.v !== 0 && x > F.x - 30 && x < F.x + 60;
    for (const h of g.heroes) {
      if (!h.alive || F.hit.has(h) || h.plat || h.y < GROUND - 60 || !front(h.x) || h.state === 'roll' || h.state === 'dash') continue;
      F.hit.add(h); h.state = 'hurt'; h.st = 0; h.vx = -260; h.vy = -420; h.onGround = false; h.swing = null; h.lasso = null; g.msg('SPLASH!', h.x, h.y - 130, '#7ad6ff', 0.9);
    }
    for (const fo of g.foes) {
      if (fo.dead || F.hit.has(fo) || fo.plat || fo.state === 'door' || fo.state === 'window' || !front(fo.x)) continue;
      F.hit.add(fo);
      if (fo === this.f) { g.hitFoe(fo, 6, undefined, 0); fo.stun = 3; (fo as any).tell = 0; fo.flash = 0.12; g.msg('WASHED OUT!', fo.x, fo.y - 160, '#7ad6ff', 1.4); }
      else if (fo.kind !== 'rider') g.hitFoe(fo, 4, undefined, -220);
    }
    // a boss on a roof gets drenched and stunned all the same
    if (!F.hit.has('roof') && F.t > 0.3 && this.f.plat && !this.f.dead) { F.hit.add('roof'); this.f.stun = Math.max(this.f.stun, 2.2); (this.f as any).tell = 0; g.msg('SOAKED!', this.f.x, this.f.y - 160, '#7ad6ff', 1.2); }
  }
  updBell(dt: number) { const L = this.bell; if (!L) return; L.cd = Math.max(0, L.cd - dt); L.hitT = Math.max(0, L.hitT - dt); L.av += (-30 * Math.sin(L.ang) - 1.2 * L.av) * dt; L.ang += L.av * dt; }
  updHat(dt: number) {
    const H = this.hat; if (!H || H.landed) return;
    H.vy += 1300 * dt; H.x += H.vx * dt; H.y += H.vy * dt; H.rot += H.vr * dt;
    if (H.vy > 0 && H.y >= H.floor) { H.y = H.floor; H.landed = true; H.rot = 0; this.g.dust(H.x, H.y); }
  }

  // ------------------------------------------------------------ 10. the finish
  onDeath(by: Hero | undefined) {
    const g = this.g, f = this.f; this.stage = 'finish'; this.lock = true; this.st = 0; this.duel = null; this.countN = 0;
    const killer = by && by.alive ? by : g.nearestHero(f.x, f.y);
    this.finish = { t: 0, by: killer, stamped: false, bonus: 0 };
    g.slowmo = 2.6; g.freeze = 0.3; g.shake = 16;
    g.bullets = g.bullets.filter((b) => !b.foe);
    for (const fo of g.foes) if (fo !== f && !fo.dead) g.hitFoe(fo, 99, undefined, Math.sign(fo.x - f.x) * 200);
    // the deck goes up in the wind
    const wind = this.chase ? -260 : -60;
    for (let i = 0; i < 40; i++) g.parts.push({ x: f.x + rnd(-20, 20), y: f.y - rnd(40, 100), vx: rnd(-260, 260) + wind, vy: rnd(-520, -120), life: rnd(2.2, 3.6), max: 3.6, kind: 'pcard', s: rnd(0.8, 1.2), g: 260, rot: rnd(0, 6), vr: rnd(-10, 10), col: Math.random() < 0.5 ? '#c0182a' : '#1a0d14' });
    // and his hat sails down to land at the shooter's feet
    if (killer) {
      const sx = this.hat?.landed ? this.hat.x : f.x, sy = this.hat?.landed ? this.hat.y - 10 : f.y - 120;
      const floor = killer.plat ? killer.plat.y : GROUND; const tx = killer.x + killer.face * 36; const T = 1.5;
      this.hat = { x: sx, y: sy, vx: (tx - sx) / T, vy: (floor - sy - 0.5 * 1300 * T * T) / T, rot: 0, vr: 6, floor, landed: false, plat: killer.plat };
    }
    // partners' bonus when both heroes put lead in him
    const hs = g.heroes.filter((h) => (this.dmgBy.get(h) || 0) >= FOE.boss.hp * 0.12);
    if (g.heroes.length > 1 && hs.length >= 2) { this.finish.bonus = 2000; for (const h of g.heroes) { h.score += 2000; g.msg('PARTNERS\' BONUS +$2,000', h.x, h.y - 170, '#7affb0', 2.4); } }
    sfx.musicLevel(0, 1.2);
    if (this.chase) { this.run = { t: 0, R: RUN_D0, ph: 'wait', pt: 0, hero: null, seq: [], step: 0, win: 0, slip: 0, bx: 0, fall: 0, bonus: 0, flash: 0, eg: null, camY: 0 }; this.chase.lock = false; }
  }
  updFinish(dt: number) {
    const F = this.finish!;
    if (this.run && this.run.ph !== 'end') { F.t = Math.min(1.5, F.t + dt); this.updRun(dt); return; }
    F.t += dt; this.holdBailed(dt);
    if (F.t > 2.7 && !F.stamped) { F.stamped = true; sfx.stamp(); this.g.shake = 8; }
  }
  get done() { return !!this.finish && this.finish.t > 3.0; }

  // ------------------------------------------------------------ B9. the runaway engine: the bridge at Silver Creek is out
  get engine() { const C = this.chase!; return C.cars[C.cars.length - 1]; }
  // screen-independent world x of the broken end of the bridge (it slides towards the engine as the land streams past)
  breakX() { const Rn = this.run, C = this.chase; return Rn && C ? C.x1 + Rn.R : 0; }
  updRun(dt: number) {
    const Rn = this.run!, g = this.g, C = this.chase!, eng = this.engine; Rn.t += dt; Rn.pt += dt;
    Rn.flash = Math.max(0, Rn.flash - dt * 2);
    if (Rn.ph !== 'wait') { const dR = C.speed * dt; Rn.R -= dR; }
    const act = g.heroes.filter((h) => h.alive && !h.out);
    if (Rn.ph === 'wait') {
      if (Rn.t > 2.3) {
        Rn.ph = 'go'; Rn.pt = 0; this.lock = false; this.st = 0;
        g.banner = { text: 'RUNAWAY!', sub: 'THE BRIDGE IS OUT! GET TO THE CAB AND PULL THE BRAKE!', t: 3 };
        sfx.whistle(1); sfx.musicLevel(0.8, 0.4); sfx.musicSpeed(1.25);
      }
      return;
    }
    // into the cab: the first one on the engine takes the brake lever
    if (Rn.ph === 'go') {
      const h = act.find((x) => x.devId !== 'cpu' && x.onGround && (x.plat === eng.plat || x.x >= eng.plat.x0));
      if (h) {
        Rn.ph = 'qte'; Rn.pt = 0; Rn.hero = h; Rn.step = 0; Rn.win = 1.15; Rn.slip = 0;
        Rn.seq = [0, 1, 2, 3].map(() => QTE_ACTS[Math.floor(Math.random() * QTE_ACTS.length)]);
        h.vx = 0; h.face = 1; g.msg('PULL THE BRAKE!', h.x, h.y - 170, '#ffd36b', 1.4); sfx.knock();
      }
    }
    if (Rn.ph === 'qte') {
      const h = Rn.hero!; if (h) { h.vx = 0; h.face = 1; }
      Rn.slip = Math.max(0, Rn.slip - dt); Rn.win -= dt;
      if (Rn.win <= 0) this.qteSlip('TOO SLOW!');
      if (h && (!h.alive || h.out)) { Rn.ph = 'go'; Rn.hero = null; }
    }
    // too close to stop now: jump clear
    if ((Rn.ph === 'go' || Rn.ph === 'qte') && Rn.R < RUN_LATE) {
      Rn.ph = 'late'; Rn.pt = 0; Rn.hero = null;
      g.banner = { text: 'TOO LATE TO STOP!', sub: 'JUMP CLEAR!', t: 2 }; sfx.whistle(1);
    }
    if (Rn.ph === 'late' && Rn.R <= RUN_EDGE + 30) { for (const h of act) this.bail(h); }
    // braking: wheels locked, sparks pouring off them, the speed dies away to nothing right at the edge
    if (Rn.ph === 'brake') {
      const vMax = 950 * Math.sqrt(Math.max(0, Rn.R - RUN_EDGE) / RUN_BITE);
      C.speed = Math.max(0, Math.min(C.speed, vMax));
      if (Rn.R - RUN_EDGE < 3 || C.speed < 8) { C.speed = 0; Rn.R = RUN_EDGE; this.stopped(); }
      g.shake = Math.max(g.shake, 2 + C.speed / 300);
      const n = Math.ceil(dt * (40 + C.speed * 0.08));
      for (let i = 0; i < n; i++) {
        const vis = C.cars.slice(this.cutAt).filter((c) => !c.gone && c.x + c.w > g.camX - 20 && c.x < g.camX + VW + 20); if (!vis.length) break;
        const c = vis[Math.floor(Math.random() * vis.length)]; const wx = c.x + c.w * (Math.random() < 0.5 ? 0.16 : 0.84) + rnd(-26, 26);
        g.parts.push({ x: wx, y: GROUND - 8, vx: -rnd(200, 520) * (0.3 + C.speed / 950), vy: -rnd(60, 280), life: rnd(0.25, 0.5), max: 0.5, kind: 'spark', s: 2.4, g: 900 });
      }
      if (Math.random() < dt * 3) sfx.brake();
    }
    if (Rn.ph === 'stopped') {
      if (Math.random() < dt * 6) g.parts.push({ x: eng.x + eng.w * rnd(0.3, 0.9), y: GROUND - rnd(10, 40), vx: rnd(-40, 40), vy: -rnd(40, 110), life: 1.4, max: 1.4, kind: 'puff', s: rnd(16, 28), col: '#ece4ec' });
      if (Rn.pt > 3.2) this.endRun();
    }
    // bailing out: the heroes leap off the side, the engine runs off the broken end and plunges into the canyon
    this.holdBailed(dt);
    const art = !!ART.atlas.crash;
    if (Rn.ph === 'bail') {
      // the last stretch plays out slowly so you can watch her go over
      if (Rn.R < 500) C.speed = Math.max(230, C.speed - 1500 * dt);
      if (Rn.R < 0) {
        Rn.fall += dt;
        // a slow-motion beat as she tips over the edge
        if (!Rn.bx) { Rn.bx = 1; sfx.creakBig(); sfx.whistle(1); g.shake = 8; if (art) g.slowmo = 1.3; }
        if (!art) { if (Rn.R < -(eng.w + 230)) { Rn.flash = 1; g.shake = 22; sfx.boom(); setTimeout(() => sfx.boom(), 300); setTimeout(() => sfx.boom(), 700); Rn.ph = 'crash'; Rn.pt = 0; } }
        else if (!Rn.eg && -Rn.R > eng.w * 0.55) { Rn.eg = { dx: -Rn.R - eng.w / 2, y: GROUND - 130, vx: Math.max(200, C.speed), vy: 80, t: 0, hit: 0 }; sfx.swoosh(); g.slowmo = 1.0; }
      }
    }
    // the engine falls: nose first, over onto her back, down to the canyon floor
    const E = Rn.eg;
    if (E && !E.hit) {
      E.t += dt; E.vy += 1100 * dt; E.vx *= 1 - 0.4 * dt; E.dx += E.vx * dt; E.y += E.vy * dt;
      const ex = this.breakX() + E.dx;
      if (Math.random() < dt * 30) g.parts.push({ x: ex + rnd(-60, 60), y: E.y - rnd(60, 200), vx: rnd(-30, 30), vy: -rnd(40, 120), life: rnd(1, 1.6), max: 1.6, kind: 'puff', s: rnd(20, 34), col: Math.random() < 0.5 ? '#ece4ec' : '#5a4a50' });
      if (E.y >= CANYON_FLOOR - 150) { E.y = CANYON_FLOOR - 150; E.hit = 0.0001; this.impact(ex); }
    }
    if (E && E.hit) {
      E.hit += dt; const ex = this.breakX() + E.dx;
      // the wreck burns at the bottom, black smoke climbing out of the canyon and cinders flying up past the rim
      if (Math.random() < dt * 16) g.parts.push({ x: ex + rnd(-110, 110), y: CANYON_FLOOR - rnd(40, 160), vx: rnd(-30, 50), vy: -rnd(90, 170), life: rnd(2.4, 3.4), max: 3.4, kind: 'puff', s: rnd(40, 70), col: Math.random() < 0.7 ? '#2a1e24' : '#4a3a40' });
      if (Math.random() < dt * 34) g.parts.push({ x: ex + rnd(-120, 120), y: CANYON_FLOOR - 40, vx: rnd(-140, 140), vy: -rnd(320, 640), life: rnd(1, 1.6), max: 1.6, kind: 'cinder', s: rnd(2, 3.4), g: 260 });
      if (E.hit > 0.6 && Math.random() < dt * 14) g.parts.push({ x: ex + rnd(-120, 120), y: CANYON_FLOOR - rnd(10, 60), vx: 0, vy: -rnd(10, 30), life: rnd(0.5, 0.9), max: 0.9, kind: 'fire', s: rnd(10, 20) });
    }
    // the cars behind follow her down one by one, each landing with its own crash
    if (Rn.ph === 'bail' || Rn.ph === 'crash') {
      const bx = this.breakX();
      for (let i = this.cutAt; i < C.cars.length - (art ? 1 : 0); i++) {
        const c = C.cars[i]; if (c.gone || c.landed) continue;
        const over = c.x + c.w - bx; if (Math.max(0, over - c.w) * 1.6 < CANYON_FLOOR - GROUND - 60) continue;
        c.landed = true; g.shake = Math.max(g.shake, 12); sfx.boom(); g.flashT = 0.15;
        g.parts.push({ x: bx + 80, y: CANYON_FLOOR - 40, vx: 0, vy: 0, life: 0.7, max: 0.7, kind: 'boom', s: 90 });
        for (let k = 0; k < 4; k++) g.parts.push({ x: bx + rnd(40, 160), y: CANYON_FLOOR - 50, vx: rnd(-260, 260), vy: -rnd(500, 820), life: rnd(1.2, 1.8), max: 1.8, kind: 'wreck', s: 6 + Math.floor(Math.random() * 6), rot: rnd(0, 6), vr: rnd(-9, 9), g: 1300 });
      }
    }
    if (Rn.ph === 'crash') {
      Rn.fall += dt; C.speed = Math.max(0, C.speed - (art ? 45 : 500) * dt);
      if (!art) {
        // smoke and fire boiling up out of the canyon
        const bx = this.breakX() + 160;
        if (Math.random() < dt * 14) g.parts.push({ x: bx + rnd(-90, 90), y: GROUND + 40, vx: rnd(-40, 40), vy: -rnd(60, 140), life: rnd(2, 3), max: 3, kind: 'puff', s: rnd(34, 60), col: Math.random() < 0.6 ? '#3e3036' : '#5a4a50' });
        if (Math.random() < dt * 30) g.parts.push({ x: bx + rnd(-80, 80), y: GROUND + 30, vx: rnd(-120, 120), vy: -rnd(200, 420), life: rnd(0.8, 1.4), max: 1.4, kind: 'cinder', s: rnd(1.8, 3), g: 300 });
      }
      if (Rn.pt > (art ? 4.6 : 2.6)) this.endRun();
    }
    // the camera looks ahead down the track while the engine runs away
    let want = C.x1 - VW + (Rn.ph === 'brake' || Rn.ph === 'stopped' || Rn.ph === 'late' || Rn.ph === 'bail' || Rn.ph === 'crash' ? 420 : 300);
    // as she goes over, the camera stays on the edge so you see each car follow the engine down
    if ((Rn.ph === 'bail' || Rn.ph === 'crash') && Rn.R < 0) want = this.breakX() - VW * 0.62;
    // once she leaves the rails the camera goes with her, down into the canyon, then lifts to watch the fireball climb out over the rim
    if (E) want = this.breakX() + E.dx - VW * 0.5;
    if (Rn.ph !== 'go' && Rn.ph !== 'qte') g.camX += (want - g.camX) * Math.min(1, dt * 2.5);
    const wantY = !E ? 0 : E.hit ? (E.hit < 1.1 ? 270 : 165) : Math.max(0, Math.min(270, E.y - GROUND + 130));
    Rn.camY = (Rn.camY || 0) + (wantY - (Rn.camY || 0)) * Math.min(1, dt * (E && !E.hit ? 9 : 1.4));
  }
  // she hits the bottom: a white flash, three booms, the fireball, and the pieces of her flung up out of the canyon
  impact(ex: number) {
    const Rn = this.run!, g = this.g;
    Rn.flash = 0.85; g.shake = 26; Rn.ph = 'crash'; Rn.pt = 0; g.slowmo = 0;
    sfx.boom(); setTimeout(() => sfx.boom(), 260); setTimeout(() => sfx.boom(), 620);
    for (let k = 0; k < 10; k++) g.parts.push({ x: ex + rnd(-80, 80), y: CANYON_FLOOR - 60, vx: rnd(-380, 380), vy: -rnd(720, 1180), life: rnd(1.6, 2.4), max: 2.4, kind: 'wreck', s: 6 + (k % 6), rot: rnd(0, 6), vr: rnd(-10, 10), g: 1300 });
    for (let k = 0; k < 40; k++) g.parts.push({ x: ex + rnd(-100, 100), y: CANYON_FLOOR - 40, vx: rnd(-420, 420), vy: -rnd(400, 1000), life: rnd(0.8, 1.6), max: 1.6, kind: 'cinder', s: rnd(2, 4), g: 700 });
  }
  // heroes who jumped clear sail off the side and stay out of the picture till the stage ends
  holdBailed(dt: number) {
    for (const h of this.g.heroes) { const B = (h as any).bail; if (!B) continue; B.t += dt; h.x = B.x - 420 * B.t; h.y = Math.min(B.y - 760 * B.t + 1100 * B.t * B.t, VH + 1400); h.plat = null; h.onGround = false; h.vy = 0; h.vx = 0; h.inv = Math.max(h.inv, 1); }
  }
  qteGood() {
    const Rn = this.run!, g = this.g, h = Rn.hero!;
    Rn.step++; sfx.knock(); sfx.wood(false); g.shake = Math.max(g.shake, 4);
    if (Rn.step >= Rn.seq.length) {
      Rn.ph = 'brake'; Rn.pt = 0; Rn.hero = null; sfx.brake(); sfx.rack();
      g.msg('BRAKES ON!', h.x, h.y - 170, '#7affb0', 1.6); g.banner = { text: 'HOLD ON!', sub: 'WILL SHE STOP IN TIME?', t: 2.2 };
      sfx.musicLevel(0.25, 0.6);
    } else { Rn.win = Math.max(0.8, 1.15 - Rn.step * 0.08); g.spark(h.x + 20, h.y - 70, 3); }
  }
  qteSlip(why: string) {
    const Rn = this.run!, g = this.g, h = Rn.hero; if (Rn.slip > 0) { Rn.win = 1.15; return; }
    Rn.slip = 0.45; Rn.step = Math.max(0, Rn.step - 1); Rn.win = 1.15;
    Rn.seq[Rn.step] = QTE_ACTS[Math.floor(Math.random() * QTE_ACTS.length)];
    if (h) g.msg(why, h.x, h.y - 150, '#ff6a5a', 0.9); sfx.tell();
  }
  bail(h: Hero) {
    const Rn = this.run!, g = this.g; if ((h as any).bail) return;
    (h as any).bail = { t: 0, x: h.x, y: h.y };
    const close = Math.max(0, Math.min(1, 1 - (Rn.R - RUN_EDGE) / (RUN_LATE - RUN_EDGE)));
    const pay = Rn.R <= RUN_EDGE + 30 ? 500 : 1000 + Math.round(close * 20) * 100;
    h.score += pay; Rn.bonus = Math.max(Rn.bonus, pay);
    g.msg((pay >= 2500 ? 'DAREDEVIL! ' : 'JUMPED CLEAR! ') + '+$' + pay.toLocaleString('en-US'), h.x, h.y - 170, '#ffd36b', 2); sfx.jump(); sfx.swoosh();
    // once anyone jumps the others go with them
    if (Rn.ph !== 'bail') { Rn.ph = 'bail'; Rn.pt = 0; this.lock = true; for (const o of g.heroes) if (o !== h && o.alive && !o.out) this.bail(o); }
  }
  stopped() {
    const Rn = this.run!, g = this.g; if (Rn.ph === 'stopped') return;
    Rn.ph = 'stopped'; Rn.pt = 0; this.lock = true; g.shake = 10; sfx.boom(); sfx.stamp();
    const pay = 5000; Rn.bonus = pay;
    for (const h of g.heroes) if (!h.out) { h.score += pay; g.msg('+$5,000', h.x, h.y - 150, '#ffe08a', 2.4); }
    g.banner = { text: 'SAVED THE 4:15!', sub: 'STOPPED AT THE VERY EDGE  +$5,000', t: 3 }; sfx.fanfare();
  }
  endRun() {
    const Rn = this.run!; Rn.ph = 'end'; this.lock = true;
    if (this.finish) { this.finish.t = 1.5; this.finish.bonus += Rn.bonus; }
  }
}
