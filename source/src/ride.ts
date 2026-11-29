// Between the town and the train: Gideon has jumped the departing express, so the hunters take to their horses.
// A short gallop across the desert: outlaw riders overtake and cut across, logs roll into the trail (JUMP them),
// then the last carriage comes into view and they leap aboard, which starts the carriage fight.
import type { Game, Hero } from './game';
import { Foe } from './game';
import { GROUND } from './level';
import * as sfx from './audio';

const VW = 960;
export const RIDE_X = 30000;
export const RIDE_LEN = 24;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export interface Log { x: number; kind: 0 | 1; hit: Set<Hero>; warned: boolean }

export class Ride {
  g: Game; t = 0; scroll = 0; speed = 640; logs: Log[] = [];
  want = new Map<Hero, number>(); aimBack = new Map<Hero, boolean>();
  // [time, what]: r = rider overtaking from behind, f = rider coming the other way, l = log, b = big rock
  plan: [number, string][] = [
    [1.6, 'r'], [3.4, 'l'], [4.6, 'f'], [6.2, 'r'], [6.9, 'r'], [8.4, 'l'], [9.6, 'f'], [11, 'b'], [12.2, 'r'], [13, 'f'],
    [14.6, 'l'], [15.8, 'r'], [16.4, 'r'], [17.6, 'f'], [18.8, 'l'], [19.6, 'r'], [20.6, 'b'],
  ];
  next = 0; trainX = VW + 500; leapT = -1; done = false;
  constructor(g: Game) {
    this.g = g;
    g.camX = RIDE_X; g.xMax = RIDE_X + VW - 20; g.plats = []; g.covers = []; g.ladders = []; g.hooks = [];
    g.bullets = []; g.pickups = []; g.pending = []; g.foes = g.foes.filter((f) => f.kind === 'boss');
    g.life.train.state = 'done'; g.life.train.smoke = [];
    g.heroes.forEach((h, i) => { h.x = RIDE_X + 200 + i * 130; h.y = GROUND; h.vy = 0; h.vx = 0; h.onGround = true; h.plat = null; h.swing = null; h.lasso = null; h.ladder = null; h.face = 1; if (h.alive) h.state = 'normal'; });
    g.banner = { text: 'SADDLE UP!', sub: 'RIDE HIM DOWN BEFORE THE TRAIN GETS AWAY', t: 2.6 };
  }
  // no sliding, kneeling or lassoing in the saddle; left/right nudges the horse along the trail
  input() {
    for (const h of this.g.heroes) {
      const p = h.pad;
      // hold back to twist round in the saddle and shoot behind you
      const back = p.x < -0.2 && this.leapT < 0; this.aimBack.set(h, back); h.face = back ? -1 : 1;
      // shooting behind holds your place in the gallop instead of dropping back
      this.want.set(h, back && p.fire ? 0 : p.x);
      p.x = 0; p.leftP = false; p.rightP = false; p.move = false; p.moveP = false;
      if (p.y > 0) { p.y = 0; p.downP = false; }
      if (this.leapT >= 0) { p.fire = false; p.fireP = false; p.jump = false; p.jumpP = false; p.special = false; p.specialP = false; p.y = 0; }
    }
  }
  update(dt: number) {
    const g = this.g; this.t += dt; this.scroll += this.speed * dt;
    // the plan
    while (this.next < this.plan.length && this.t >= this.plan[this.next][0]) {
      const [, w] = this.plan[this.next++];
      if (w === 'l' || w === 'b') { this.logs.push({ x: g.camX + VW + 60, kind: w === 'l' ? 0 : 1, hit: new Set(), warned: false }); }
      else {
        const behind = w === 'r'; const f = new Foe('rider', behind ? g.camX - 140 : g.camX + VW + 140, GROUND);
        f.state = 'ride'; f.vx = behind ? rnd(230, 300) : -rnd(300, 360); f.face = behind ? 1 : -1; f.cd = behind ? 1.6 : 0.8; (f as any).wave = -1;
        g.foes.push(f); if (behind) g.msg('<< RIDER BEHIND', g.camX + 110, 200, '#ff9a5a', 1);
      }
    }
    // heroes: hold their place in the gallop, nudged by the stick
    for (const h of g.heroes) {
      h.face = this.aimBack.get(h) ? -1 : 1;
      if (!h.alive || h.out) continue;
      const w = this.want.get(h) || 0;
      if (this.leapT < 0) h.x = Math.max(g.camX + 70, Math.min(g.camX + VW - 300, h.x + w * 300 * dt));
      if (h.onGround && Math.random() < 0.35) g.dust(h.x - 70, h.y);
      // each stride the hooves kick up a cloud of trail dust and grit that streams back behind the horse
      if (h.onGround && Math.floor(this.t * 6.5) !== Math.floor((this.t - dt) * 6.5)) {
        if (h.idx === 0) sfx.land();
        for (let i = 0; i < 4; i++) g.parts.push({ x: h.x + rnd(-80, 40), y: h.y - rnd(0, 8), vx: -rnd(180, 380), vy: -rnd(20, 110), life: rnd(0.5, 0.9), max: 0.9, kind: 'smoke', s: rnd(9, 17), col: i % 2 ? '#d8b088' : '#c09060' });
        for (let i = 0; i < 3; i++) g.parts.push({ x: h.x + rnd(-60, 30), y: h.y - 4, vx: -rnd(120, 300), vy: -rnd(120, 260), life: 0.45, max: 0.45, kind: 'chip', s: rnd(1.5, 3), rot: rnd(0, 6), vr: rnd(-12, 12), g: 1400 });
      }
    }
    for (const f of g.foes) if (f.kind === 'rider' && !f.dead && Math.random() < 0.5) g.parts.push({ x: f.x - f.face * rnd(20, 70), y: GROUND - rnd(0, 6), vx: -this.speed * 0.4 + rnd(-60, 20), vy: -rnd(20, 80), life: rnd(0.4, 0.8), max: 0.8, kind: 'smoke', s: rnd(8, 14), col: '#caa070' });
    // logs and rocks stream past at the gallop
    for (const L of this.logs) {
      L.x -= this.speed * dt;
      const w = L.kind ? 30 : 46, top = L.kind ? 44 : 30;
      if (!L.warned && L.x < g.camX + VW - 40) { L.warned = true; g.msg('JUMP!', L.x, GROUND - 90, '#ffd36b', 0.9); }
      for (const h of g.heroes) {
        if (!h.alive || h.out || L.hit.has(h) || h.state === 'downed') continue;
        if (Math.abs(h.x + 20 - L.x) < w + 30 && h.y > GROUND - top) { L.hit.add(h); g.msg('THROWN!', h.x, h.y - 150, '#ff6a6a', 1); g.hurtHero(h, h.x + 40); g.shake = Math.max(g.shake, 6); }
      }
    }
    this.logs = this.logs.filter((L) => L.x > g.camX - 120);
    // the train's last carriage comes into view, then they leap aboard
    if (this.t > RIDE_LEN - 3.4) {
      this.trainX = Math.max(VW - 330, this.trainX - 260 * dt);
      if (this.t - dt <= RIDE_LEN - 3.4) { g.msg('THERE\'S THE TRAIN!', g.camX + VW - 260, 170, '#ffd36b', 1.6); sfx.whistle(1); }
    }
    if (this.t > RIDE_LEN && this.leapT < 0 && !g.foes.some((f) => f.kind === 'rider' && !f.dead && f.x > g.camX - 40 && f.x < g.camX + VW + 40)) {
      this.leapT = 0; g.msg('JUMP FOR IT!', g.camX + VW / 2, 180, '#ffd36b', 1.4); sfx.swoosh();
      for (const h of g.heroes) if (h.alive && !h.out) { h.vy = -900; h.onGround = false; h.inv = Math.max(h.inv, 3); }
    }
    if (this.leapT >= 0) {
      this.leapT += dt;
      for (const h of g.heroes) if (h.alive && !h.out) h.x += 260 * dt;
      if (this.leapT > 1.1) this.done = true;
    }
  }
}
