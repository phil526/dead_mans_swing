// The bosses of stages 2 to 5.
// Stage 2, the Ashford Sisters: twin dynamite outlaws. One holds the high ground on the headframe and lobs dynamite, the
// other works the ground with her revolver and charges; every so often they swap places. Lose one and the other goes wild.
// Stage 3, Senora Calavera: a knife duellist. Knife fans, a dash slash, a parry stance that throws your shots back at you
// (stop shooting while her blade glows), and vanishing in a burst of rose petals to strike from behind.
// Stage 4, Brother Ezekiel Cole: a preacher with a twin-barrel shotgun in his Bible. Point-blank blasts, a sermon that
// brings up columns of fire under you (watch for the glowing ground), his flock rising to help, and a leaping slam.
// Stage 5, Colonel Augustus Thorne: the cartel boss with a steam-driven rotary gun for an arm. Sweeping gatling fire
// (hide behind cover, or roll), a steam-fist charge, grenades and troops; after a long burst the arm overheats and
// vents steam, and that's the moment to pour it on (double damage). Three phases, each faster.
import { GROUND, BOSS_X } from './level';
import { ART } from './assets';
import * as sfx from './audio';
import type { Game, Hero, Plat } from './game';
import { Foe, FOE } from './game';

export const BOSS2_KINDS = new Set(['ruby', 'garnet', 'calavera', 'ezekiel', 'thorne']);
const VW = 960, G = 1900;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
// frames: the sisters' atlas holds Ruby 0-7 and Garnet 8-15 (idle, run, run, throw, shoot, jump, hit, down);
// Calavera's: idle, run, run, throw, dash slash, parry, vanish, hit, down, taunt
export const SIS = { idle: 0, run: [1, 2], throw: 3, shoot: 4, jump: 5, hit: 6, down: 7 };
export const CAL = { idle: 0, run: [1, 2], throw: 3, dash: 4, parry: 5, vanish: 6, hit: 7, down: 8, taunt: 9 };
// Ezekiel: idle, walk, walk, blast, reload, preach, leap, hit, down, point.  Thorne: idle, walk, walk, gatling, spin-up, punch, throw, vent, hit, down
export const EZK = { idle: 0, run: [1, 2], blast: 3, reload: 4, preach: 5, leap: 6, hit: 7, down: 8, point: 9 };
export const THN = { idle: 0, run: [1, 2], gat: 3, spin: 4, punch: 5, throw: 6, vent: 7, hit: 8, down: 9 };
export const BOSS_INFO: Record<string, { name: string; reward: string }> = {
  sisters: { name: 'THE ASHFORD SISTERS', reward: '$8,000' }, calavera: { name: 'SENORA CALAVERA', reward: '$10,000' },
  ezekiel: { name: 'BROTHER EZEKIEL COLE', reward: '$15,000' }, thorne: { name: 'COLONEL AUGUSTUS THORNE', reward: '$50,000' },
};
interface Pillar { x: number; t: number; warn: number; burn: number; hit: Set<Hero> }

type Move = 'toss' | 'bundle' | 'shoot' | 'charge' | 'fan' | 'dash' | 'parry' | 'vanish' | 'rain' | 'blast' | 'sermon' | 'flock' | 'leap' | 'gatling' | 'punch' | 'grenade' | 'troops';
interface BA { tell: number; move: Move | null; post: number; to: Plat | null; air: boolean; hops: number; burst: number; dashHit: Set<Hero>; vanish: number; parried: number; pose: string; }

export class Boss2 {
  g: Game; kind: string; foes: Foe[] = []; main: Foe; t = 0; intro = 2.6; rage = false; swapT = 10; deadT = 0;
  x0: number; x1: number; high: Plat[] = [];
  pillars: Pillar[] = []; vent = 0; gatCount = 0; phase = 1; minions: Foe[] = [];
  constructor(g: Game, kind: string) {
    this.g = g; this.kind = kind;
    this.x0 = BOSS_X + 40; this.x1 = BOSS_X + VW - 40;
    this.high = g.plats.filter((p) => p.x0 > BOSS_X && p.x1 < BOSS_X + VW && p.y < GROUND - 120 && p.y > GROUND - 230 && p.x1 - p.x0 > 120);
    const mk = (k: string, x: number, plat: Plat | null) => {
      const f = new Foe(k, x, plat ? plat.y : GROUND); f.plat = plat; f.state = 'intro'; f.fade = 0; f.face = -1; f.onGround = true;
      (f as any).b = { tell: 0, move: null, post: 0, to: null, air: false, hops: 0, burst: 0, dashHit: new Set(), vanish: 0, parried: 0, pose: 'idle' } as BA;
      f.cd = rnd(1.2, 1.8); this.foes.push(f); g.foes.push(f); return f;
    };
    if (kind === 'sisters') {
      const hp = this.high[0] || null;
      const r = mk('ruby', hp ? (hp.x0 + hp.x1) / 2 : BOSS_X + 600, hp);
      mk('garnet', BOSS_X + VW - 170, null);
      this.main = r;
      g.banner = { text: 'WANTED', sub: 'THE ASHFORD SISTERS   $8,000', t: 3 };
    } else {
      this.main = mk(kind, BOSS_X + VW - 200, null);
      const I = BOSS_INFO[kind]; g.banner = { text: kind === 'thorne' ? 'DEAD OR ALIVE' : 'WANTED', sub: I.name + '   ' + I.reward, t: 3 };
    }
    sfx.bossIntro();
  }
  get done() { return this.foes.every((f) => f.state === 'dead') && this.deadT > 1.6; }
  get hp() { return this.foes.reduce((a, f) => a + Math.max(0, f.hp), 0); }
  get maxHp() { return this.foes.reduce((a, f) => a + FOE[f.kind].hp, 0); }
  B(f: Foe): BA { return (f as any).b; }
  // Thorne's arm venting steam: every hit counts double
  dmgMul(f: Foe) { return f.kind === 'thorne' && this.vent > 0 ? 2 : 1; }
  invulnerable(f: Foe) { return f.state === 'intro' || this.B(f).vanish > 0; }
  update(dt: number) {
    this.t += dt;
    if (this.intro > 0) {
      this.intro -= dt; for (const f of this.foes) f.fade = Math.min(1, f.fade + dt * 1.5);
      if (this.intro <= 0) for (const f of this.foes) { f.state = 'act'; f.st = 0; }
    }
    if (this.foes.every((f) => f.state === 'dead')) this.deadT += dt;
    this.updPillars(dt);
    if (this.vent > 0) {
      this.vent -= dt; const f = this.main;
      if (Math.random() < 0.6) this.g.parts.push({ x: f.x - f.face * 30 + rnd(-10, 10), y: f.y - 70, vx: rnd(-40, 40) - f.face * 60, vy: rnd(-160, -60), life: 0.8, max: 0.8, kind: 'puff', s: rnd(8, 14), col: '#ece4ec' });
    }
    // phases: Ezekiel turns up the heat below half health; Thorne has three
    const m = this.main;
    if ((m.kind === 'ezekiel' || m.kind === 'thorne') && !m.dead) {
      const k = m.hp / FOE[m.kind].hp; const ph = m.kind === 'thorne' ? (k < 0.34 ? 3 : k < 0.67 ? 2 : 1) : k < 0.5 ? 2 : 1;
      if (ph > this.phase) {
        this.phase = ph; sfx.bossWhistle(); this.g.slowmo = Math.max(this.g.slowmo, 0.5); this.g.shake = Math.max(this.g.shake, 8);
        if (m.kind === 'ezekiel') this.g.banner = { text: 'HELLFIRE!', sub: 'BROTHER EZEKIEL IS FURIOUS', t: 2 };
        else this.g.banner = ph === 2 ? { text: 'PHASE 2', sub: 'THE COLONEL CALLS HIS MEN', t: 2 } : { text: 'FULL STEAM!', sub: 'THE IRON ARM RUNS RED HOT', t: 2.2 };
        this.g.msg(m.kind === 'ezekiel' ? 'THE FIRE TAKES YOU ALL!' : ph === 2 ? 'MEN! TO ME!' : 'I BUILT THIS TERRITORY!', m.x, m.y - 170, '#ff7a3a', 2);
      }
    }
    // the sisters trade places now and then: whoever is up top drops down and the other goes up
    if (this.kind === 'sisters' && !this.rage && this.intro <= 0) {
      this.swapT -= dt;
      const live = this.foes.filter((f) => !f.dead && f.state === 'act');
      if (this.swapT <= 0 && live.length === 2 && live.every((f) => !this.B(f).move && f.onGround && f.stun <= 0)) {
        this.swapT = rnd(9, 12);
        const up = live.find((f) => f.plat), dn = live.find((f) => !f.plat);
        if (up && dn && this.high.length) {
          this.g.msg(up.kind === 'ruby' ? 'YOUR TURN, SIS!' : 'TAG, RUBY!', up.x, up.y - 150, '#ffb070', 1.3);
          this.hopTo(up, clamp(up.x + rnd(-200, 200), this.x0 + 60, this.x1 - 60), null);
          const P = this.high[Math.floor(Math.random() * this.high.length)];
          this.hopTo(dn, (P.x0 + P.x1) / 2 + rnd(-30, 30), P);
        }
      }
    }
  }
  // a jump in a clean arc to a spot (on a platform, or the ground)
  hopTo(f: Foe, x: number, P: Plat | null) {
    const B = this.B(f); const ty = P ? P.y : GROUND; const T = 0.75 + Math.abs(ty - f.y) / 900;
    f.vx = (x - f.x) / T; f.vy = (ty - f.y - 0.5 * G * T * T) / T; f.onGround = false; f.plat = null; B.to = P; B.air = true; B.move = null; B.tell = 0;
    f.face = f.vx > 0 ? 1 : -1; sfx.jump();
  }
  // bosses shrug off single shots; enough damage in a row knocks them back a step (a flinch), which also spoils a wind-up
  hurt(f: Foe, d: number) {
    const A = f as any, B = this.B(f); if (B.move === 'charge' || B.move === 'dash' || !f.onGround) return;
    A.poise = (A.poise || 0) + d;
    if (A.poise >= (this.rage ? 16 : 11)) { A.poise = 0; f.stun = 0.35; if (B.tell > 0) { B.move = null; B.tell = 0; f.cd = Math.min(f.cd, 0.6); } }
  }
  // Calavera's parry: while her stance is up, shots are knocked back at whoever fired them
  parry(f: Foe, by?: Hero): boolean {
    const B = this.B(f); if (f.kind !== 'calavera' || B.move !== 'parry' || B.tell > 0) return false;
    const g = this.g; B.parried++; sfx.ricochet(); g.spark(f.x + f.face * 24, f.y - 80, 4);
    if (by && B.parried % 2 === 1) g.foeShoot(f, by, 620, 0, 'knife', f.y - 80);
    if (B.parried === 1) g.msg('PARRIED!', f.x, f.y - 160, '#ff9ad0', 0.9);
    return true;
  }
  onDeath(f: Foe, by?: Hero) {
    const g = this.g; void by;
    if (this.kind === 'sisters') {
      const other = this.foes.find((o) => o !== f && !o.dead);
      if (other) {
        this.rage = true; other.hp = Math.min(FOE[other.kind].hp, other.hp + 12);
        g.msg(f.kind === 'ruby' ? 'RUBY!! YOU\'LL PAY FOR THAT!' : 'GARNET!! NOW I\'M MAD!', other.x, other.y - 160, '#ff5a3a', 2.2);
        g.banner = { text: 'SHE\'S FURIOUS!', sub: 'ONE SISTER DOWN', t: 2 }; sfx.bossWhistle(); g.slowmo = 0.8;
      } else g.banner = { text: 'THE ASHFORD SISTERS', sub: 'BROUGHT IN  +$8,000', t: 3 };
    } else {
      const I = BOSS_INFO[this.kind]; g.banner = { text: I.name, sub: 'BROUGHT IN  +' + I.reward, t: 3 };
      this.pillars = []; this.vent = 0;
      // his men give up when he falls
      for (const o of g.foes) if (!o.dead && !BOSS2_KINDS.has(o.kind)) g.hitFoe(o, 99, by, 0);
    }
  }
  // ------------------------------------------------------------ Ezekiel's columns of fire
  updPillars(dt: number) {
    const g = this.g;
    for (const P of this.pillars) {
      P.t += dt;
      if (P.t < P.warn) { if (Math.random() < 0.5) g.parts.push({ x: P.x + rnd(-26, 26), y: GROUND - 2, vx: 0, vy: rnd(-90, -30), life: 0.4, max: 0.4, kind: 'cinder', s: 3 }); continue; }
      if (P.t - dt < P.warn) { sfx.boom(); g.shake = Math.max(g.shake, 4); }
      for (let i = 0; i < 3; i++) g.parts.push({ x: P.x + rnd(-24, 24), y: GROUND - rnd(0, 20), vx: rnd(-20, 20), vy: rnd(-520, -320), life: rnd(0.35, 0.6), max: 0.6, kind: 'fire', s: rnd(10, 18) });
      for (const h of g.heroes) if (h.alive && !h.out && !P.hit.has(h) && Math.abs(h.x - P.x) < 36 && h.y > GROUND - 170) { P.hit.add(h); g.hurtHero(h, P.x); }
    }
    this.pillars = this.pillars.filter((P) => P.t < P.warn + P.burn);
  }
  slam(f: Foe) {
    const g = this.g; g.shake = Math.max(g.shake, 12); sfx.boom(); g.dust(f.x - 40, GROUND); g.dust(f.x + 40, GROUND);
    for (let i = 0; i < 14; i++) g.parts.push({ x: f.x + rnd(-120, 120), y: GROUND - 4, vx: rnd(-200, 200), vy: rnd(-240, -80), life: 0.6, max: 0.6, kind: 'chip', s: rnd(3, 5), g: 900, rot: rnd(0, 6), vr: rnd(-10, 10) });
    for (const h of g.heroes) if (h.alive && !h.out && h.onGround && Math.abs(h.x - f.x) < 170) g.hurtHero(h, f.x);
  }

  // ------------------------------------------------------------ per-boss update
  updFoe(f: Foe, dt: number) {
    const g = this.g, B = this.B(f);
    if (f.state === 'dying') {
      f.vy += G * dt; f.x += f.vx * dt; f.vx *= 0.96; const floor = f.plat ? f.plat.y : GROUND;
      f.y = Math.min(floor, f.y + f.vy * dt); if (f.y >= floor) { f.vy = 0; if (f.st > 0.3 && !f.plat) { /* lands */ } }
      // knocked off a high platform: fall to the ground
      if (f.plat && f.st > 0.2) { f.plat = null; }
      if (f.st > 1.4 && f.y >= GROUND - 1) { f.state = 'dead'; f.st = 0; }
      return;
    }
    if (f.state === 'dead' || f.state === 'intro') return;
    const h = g.nearestHero(f.x, f.y); if (!h) return;
    const k = this.rage ? 0.6 : f.kind === 'calavera' && f.hp < FOE.calavera.hp * 0.5 ? 0.72 : f.kind === 'ezekiel' || f.kind === 'thorne' ? [1, 1, 0.8, 0.62][this.phase] : 1; // cooldown scale
    B.post = Math.max(0, B.post - dt); B.vanish = Math.max(0, B.vanish - dt);
    { const A = f as any; for (const key of ['preach', 'reload', 'slash']) if (A[key] > 0) A[key] -= dt; }
    // airborne (hops and jumps)
    if (!f.onGround) {
      f.vy += G * dt; f.x += f.vx * dt; f.y += f.vy * dt;
      const ty = B.to ? B.to.y : GROUND;
      if (f.vy > 0 && f.y >= ty) { f.y = ty; f.vy = 0; f.vx = 0; f.onGround = true; f.plat = B.to; B.air = false; g.dust(f.x, f.y); sfx.land(); f.cd = Math.min(f.cd, 0.8 * k); if ((f as any).slam) { (f as any).slam = false; this.slam(f); B.post = 0.5; } }
      f.x = clamp(f.x, this.x0, this.x1); return;
    }
    if (f.stun > 0) { f.vx = 0; return; }
    if (B.vanish > 0) return;
    if (f.kind === 'thorne' && this.vent > 0) { f.vx = 0; return; }
    if (!B.move) f.face = h.x > f.x ? 1 : -1;
    // the move under way: a wind-up (tell), then the action
    if (B.move) {
      if (B.tell > 0) { B.tell -= dt; f.vx = 0; if (B.tell <= 0) this.act(f, h, B); return; }
      this.during(f, h, B, dt); return;
    }
    // between moves: keep a working distance
    const dx = h.x - f.x, want = f.kind === 'calavera' ? 280 : f.kind === 'ezekiel' ? 230 : f.kind === 'thorne' ? 380 : f.plat ? 0 : 320;
    let vx = 0;
    if (!f.plat) {
      if (Math.abs(dx) > want + 60) vx = Math.sign(dx); else if (Math.abs(dx) < want - 80) vx = -Math.sign(dx);
      vx *= FOE[f.kind].speed * (this.rage ? 1.3 : 1);
    } else {
      // up on the platform: pace about, never step off the edge
      vx = Math.sin(this.t * 0.9 + (f.kind === 'ruby' ? 0 : 2)) * 60; if (f.x + vx * dt < f.plat.x0 + 20 || f.x + vx * dt > f.plat.x1 - 20) vx = 0;
    }
    f.vx = vx; f.x = clamp(f.x + vx * dt, f.plat ? f.plat.x0 + 18 : this.x0, f.plat ? f.plat.x1 - 18 : this.x1);
    f.cd -= dt;
    if (f.cd <= 0) this.choose(f, h, B, k);
  }
  choose(f: Foe, h: Hero, B: BA, k: number) {
    const g = this.g; let m: Move;
    if (f.kind === 'ezekiel') {
      const r = Math.random(); const near = Math.abs(h.x - f.x) < 330; this.minions = this.minions.filter((o) => !o.dead);
      m = near && r < 0.4 ? 'blast' : r < 0.62 ? 'sermon' : r < 0.78 && this.minions.length < 2 ? 'flock' : r < 0.9 ? 'leap' : 'blast';
      B.tell = m === 'blast' ? 0.5 : m === 'sermon' ? 0.75 : m === 'flock' ? 0.6 : 0.4;
      if (m === 'sermon') g.msg(['REPENT!', 'BURN, SINNERS!', 'PURIFICATION!'][Math.floor(Math.random() * 3)], f.x, f.y - 160, '#ff9a3a', 1.1);
      f.cd = rnd(1.4, 2.1) * k;
    } else if (f.kind === 'thorne') {
      const r = Math.random(); this.minions = this.minions.filter((o) => !o.dead);
      m = r < 0.42 ? 'gatling' : r < 0.64 ? 'punch' : r < 0.84 || this.phase < 2 || this.minions.length >= 2 ? 'grenade' : 'troops';
      if (m === 'punch' && Math.abs(h.x - f.x) < 120) m = 'gatling';
      B.tell = m === 'gatling' ? 0.85 : m === 'punch' ? 0.6 : 0.5;
      if (m === 'gatling') sfx.bossWhistle();
      f.cd = rnd(1.5, 2.2) * k;
    } else if (f.kind === 'calavera') {
      const ph2 = f.hp < FOE.calavera.hp * 0.5; const r = Math.random();
      m = r < 0.3 ? 'fan' : r < 0.52 ? 'dash' : r < 0.7 ? 'parry' : r < 0.86 ? 'vanish' : ph2 ? 'rain' : 'fan';
      B.tell = m === 'dash' ? 0.55 : m === 'parry' ? 0.25 : m === 'vanish' ? 0.35 : 0.5;
      if (m === 'parry') g.msg('EN GARDE!', f.x, f.y - 150, '#ff9ad0', 1);
      f.cd = rnd(1.3, 2.0) * k;
    } else {
      const up = !!f.plat; const r = Math.random();
      m = up ? (this.rage && r < 0.5 ? 'bundle' : 'toss') : r < 0.45 ? 'shoot' : r < 0.75 ? 'toss' : this.rage ? 'bundle' : 'charge';
      if (m === 'charge' && Math.abs(h.x - f.x) < 140) m = 'shoot';
      B.tell = m === 'charge' ? 0.6 : m === 'bundle' ? 0.55 : 0.42;
      f.cd = rnd(1.4, 2.2) * k;
    }
    B.move = m; f.vx = 0; sfx.tell();
  }
  // the move goes off
  act(f: Foe, h: Hero, B: BA) {
    const g = this.g;
    switch (B.move) {
      case 'toss': g.throwDynamite(f, h); B.post = 0.35; B.move = null; break;
      case 'bundle': {
        // three sticks at once, spread round the target
        for (const dx of [-120, 0, 120]) { const fake = { ...h, x: h.x + dx, vx: 0 } as Hero; g.throwDynamite(f, fake); }
        g.msg('CATCH!', f.x, f.y - 150, '#ffb070', 0.9); B.post = 0.5; B.move = null; break;
      }
      case 'shoot': B.burst = this.rage ? 5 : 3; (f as any).sht = 0; break;
      case 'charge': f.vx = f.face * 640; B.dashHit.clear(); (f as any).run = 0.7; sfx.dash(); break;
      case 'fan': {
        const n = f.hp < FOE.calavera.hp * 0.5 ? 5 : 3;
        for (let i = 0; i < n; i++) g.foeShoot(f, h, 560, (i - (n - 1) / 2) * 0.13, 'knife', f.y - 84);
        sfx.knife(); B.post = 0.4; B.move = null; break;
      }
      case 'dash': f.vx = f.face * 980; B.dashHit.clear(); (f as any).run = 0.5; sfx.dash(); sfx.knife(); break;
      case 'parry': (f as any).run = 1.5; B.parried = 0; break;
      case 'blast': {
        // both barrels: a wide spread of pellets; in his fury, a second blast right after
        const shots = this.phase >= 2 ? 2 : 1;
        for (let n = 0; n < shots; n++) g.x.after(n * 0.32, () => { if (f.dead) return; for (const a of [-0.26, -0.13, 0, 0.13, 0.26]) g.foeShoot(f, h, 470, a, 'pellet'); sfx.shotgun(); g.shake = Math.max(g.shake, 5); g.flashAt(f.x + f.face * 70, f.y - 86, f.face, 0, 2); });
        B.post = 0.4 + shots * 0.32; (f as any).reload = B.post + 0.7; B.move = null; break;
      }
      case 'sermon': {
        const n = this.phase >= 2 ? 5 : 3; const xs = [h.x];
        for (let i = 1; i < n; i++) xs.push(h.x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * rnd(130, 170));
        xs.forEach((x, i) => this.pillars.push({ x: clamp(x, this.x0, this.x1), t: -i * 0.18, warn: 0.85, burn: 0.75, hit: new Set() }));
        (f as any).preach = 1.2; B.move = null; break;
      }
      case 'flock': {
        g.msg('RISE, MY FLOCK!', f.x, f.y - 160, '#ff9a3a', 1.4);
        for (const [kind, side] of [['knife', 'L'], [Math.random() < 0.5 ? 'rifle' : 'bomb', 'R']] as [string, string][]) { const before = g.foes.length; g.spawn([kind, side, 0, 0] as any, -1); if (g.foes.length > before) this.minions.push(g.foes[g.foes.length - 1]); }
        (f as any).preach = 0.9; B.move = null; break;
      }
      case 'leap': {
        const x = clamp(h.x + rnd(-40, 40), this.x0 + 40, this.x1 - 40); this.hopTo(f, x, null); f.vy -= 260; (f as any).slam = true;
        g.msg('JUDGEMENT!', f.x, f.y - 160, '#ff9a3a', 0.9); break;
      }
      case 'gatling': (f as any).run = this.phase >= 3 ? 2.4 : 1.7; (f as any).sht = 0; (f as any).sw = 0; sfx.rack(); break;
      case 'punch': f.vx = f.face * 760; B.dashHit.clear(); (f as any).run = 0.5; sfx.dash(); g.msg('STEAM FIST!', f.x, f.y - 160, '#ffd36b', 0.8); break;
      case 'grenade': {
        const n = this.phase >= 3 ? 3 : 2;
        for (let i = 0; i < n; i++) g.x.after(i * 0.25, () => { if (f.dead) return; const fake = { ...h, x: h.x + (i - (n - 1) / 2) * 110, vx: 0 } as Hero; g.throwDynamite(f, fake); });
        B.post = 0.4 + n * 0.25; B.move = null; break;
      }
      case 'troops': {
        g.msg('CARTEL! FORWARD!', f.x, f.y - 160, '#ffd36b', 1.2);
        for (const [kind, side] of [['rifle', 'L'], [this.phase >= 3 ? 'shield' : 'rifle', 'R']] as [string, string][]) { const before = g.foes.length; g.spawn([kind, side, 0, 0] as any, -1); if (g.foes.length > before) this.minions.push(g.foes[g.foes.length - 1]); }
        B.post = 0.5; B.move = null; break;
      }
      case 'vanish': {
        for (let i = 0; i < 26; i++) g.parts.push({ x: f.x + rnd(-30, 30), y: f.y - rnd(20, 110), vx: rnd(-160, 160), vy: rnd(-220, 40), life: rnd(0.6, 1.1), max: 1.1, kind: 'petal', s: rnd(3, 6), rot: rnd(0, 6), vr: rnd(-8, 8), g: 300 });
        B.vanish = 0.75; sfx.swoosh(); (f as any).run = 0.95; f.fade = 0;
        break;
      }
      case 'rain': {
        // up into the air, then a fan of knives straight down at you
        f.vy = -900; f.onGround = false; B.to = null; (f as any).rain = 1; B.move = null; sfx.jump();
        g.x.after(0.32, () => { if (f.dead) return; for (let i = 0; i < 5; i++) g.bullets.push({ x: f.x, y: f.y - 70, vx: (i - 2) * 90 + (h.x - f.x) * 0.4, vy: 520, life: 1.6, dmg: 1, pierce: false, foe: true, kind: 'knife', hit: new Set(), r: 6, t: 0 }); sfx.knife(); });
        break;
      }
    }
  }
  during(f: Foe, h: Hero, B: BA, dt: number) {
    const g = this.g, A = f as any;
    if (B.move === 'shoot') {
      A.sht -= dt; if (A.sht <= 0 && B.burst > 0) { g.foeShoot(f, h, 520); B.burst--; A.sht = 0.17; }
      if (B.burst <= 0 && A.sht <= -0.2) { B.move = null; B.post = 0.3; }
      return;
    }
    if (B.move === 'gatling') {
      // a sweep from high to low and back: crouch behind cover, roll through it, or get on a roof
      A.run -= dt; A.sht -= dt; A.sw += dt; f.vx = 0;
      if (A.sht <= 0) {
        A.sht = this.phase >= 3 ? 0.055 : 0.075; const sweep = Math.sin(A.sw * 2.6) * 0.3;
        g.foeShoot(f, h, 640, sweep + rnd(-0.03, 0.03)); g.flashAt(f.x + f.face * 80, f.y - 70, f.face, 0, 1.2);
        if (Math.random() < 0.5) g.parts.push({ x: f.x + f.face * 30, y: f.y - 66, vx: -f.face * rnd(60, 140), vy: rnd(-200, -120), life: 0.8, max: 0.8, kind: 'shell', s: 1, g: 1200, rot: 0, vr: 14 });
      }
      if (A.run <= 0) {
        B.move = null; this.gatCount++;
        // the arm overheats after a long burst: it has to vent
        if (this.gatCount % (this.phase >= 3 ? 3 : 2) === 0) { this.vent = this.phase >= 3 ? 1.8 : 2.4; g.msg('OVERHEATED! SHOOT HIM!', f.x, f.y - 170, '#7affb0', 1.6); sfx.fireWhoosh(); f.cd = this.vent + 0.4; }
        else B.post = 0.4;
      }
      return;
    }
    if (B.move === 'charge' || B.move === 'dash' || B.move === 'punch') {
      A.run -= dt; f.x += f.vx * dt;
      for (const o of g.heroes) if (o.alive && !o.out && !B.dashHit.has(o) && Math.abs(o.x - f.x) < 40 && o.y > f.y - 120 && o.y < f.y + 20) { B.dashHit.add(o); g.hurtHero(o, f.x - f.vx); }
      if (B.move === 'punch' && Math.random() < 0.7) g.parts.push({ x: f.x - f.face * 30, y: f.y - rnd(50, 90), vx: -f.vx * 0.2, vy: rnd(-60, 0), life: 0.5, max: 0.5, kind: 'puff', s: rnd(8, 12), col: '#ece4ec' });
      if (B.move === 'dash' && Math.random() < 0.8) g.parts.push({ x: f.x - f.face * 20, y: f.y - rnd(20, 100), vx: -f.vx * 0.05, vy: rnd(-40, 40), life: 0.4, max: 0.4, kind: 'petal', s: rnd(3, 5), rot: rnd(0, 6), vr: rnd(-6, 6) });
      if (f.x <= this.x0 || f.x >= this.x1 || A.run <= 0) { f.x = clamp(f.x, this.x0, this.x1); f.vx = 0; B.move = null; B.post = 0.4; if (f.kind !== 'calavera') g.shake = Math.max(g.shake, B.move === 'punch' ? 10 : 4); }
      return;
    }
    if (B.move === 'parry') { A.run -= dt; f.vx = 0; if (A.run <= 0) { B.move = null; if (B.parried === 0) g.msg('HMPH.', f.x, f.y - 150, '#ff9ad0', 0.7); } return; }
    if (B.move === 'vanish') {
      A.run -= dt;
      if (A.run <= 0.2 && f.fade === 0) {
        // she steps out of the petals right behind you
        const bx = clamp(h.x - h.face * 90, this.x0, this.x1); f.x = bx; f.face = h.x > f.x ? 1 : -1; f.fade = 1;
        for (let i = 0; i < 14; i++) g.parts.push({ x: f.x + rnd(-30, 30), y: f.y - rnd(20, 110), vx: rnd(-120, 120), vy: rnd(-160, 20), life: 0.8, max: 0.8, kind: 'petal', s: rnd(3, 6), rot: rnd(0, 6), vr: rnd(-8, 8), g: 300 });
        g.msg('BEHIND YOU!', f.x, f.y - 160, '#ff9ad0', 0.8);
      }
      if (A.run <= 0) {
        // the slash
        for (const o of g.heroes) if (o.alive && !o.out && Math.abs(o.x - (f.x + f.face * 40)) < 60 && o.y > f.y - 130 && o.y < f.y + 20) g.hurtHero(o, f.x);
        sfx.knife(); B.move = null; B.post = 0.45; A.slash = 0.2;
      }
      return;
    }
    B.move = null;
  }
  // which picture to show
  frame(f: Foe): number {
    const B = this.B(f), A = f as any;
    if (f.kind === 'ezekiel') {
      if (f.state === 'dying' || f.state === 'dead') return f.state === 'dying' && f.st < 0.25 ? EZK.hit : EZK.down;
      if (f.stun > 0.05) return EZK.hit;
      if (!f.onGround) return EZK.leap;
      if (B.move === 'sermon' || B.move === 'flock' || A.preach > 0) return EZK.preach;
      if (B.move === 'blast') return EZK.point;
      if (B.post > 0) return EZK.blast;
      if (A.reload > 0) return EZK.reload;
      if (Math.abs(f.vx) > 5) return EZK.run[Math.floor(f.anim * 6) % 2];
      return this.intro > 0 ? EZK.point : EZK.idle;
    }
    if (f.kind === 'thorne') {
      if (f.state === 'dying' || f.state === 'dead') return f.state === 'dying' && f.st < 0.25 ? THN.hit : THN.down;
      if (this.vent > 0) return THN.vent;
      if (f.stun > 0.05) return THN.hit;
      if (B.move === 'gatling') return B.tell > 0 ? THN.spin : THN.gat;
      if (B.move === 'punch') return THN.punch;
      if (B.move === 'grenade' || B.move === 'troops' || B.post > 0) return THN.throw;
      if (Math.abs(f.vx) > 5) return THN.run[Math.floor(f.anim * 5) % 2];
      return THN.idle;
    }
    if (f.kind === 'calavera') {
      if (f.state === 'dying' || f.state === 'dead') return f.state === 'dying' && f.st < 0.25 ? CAL.hit : CAL.down;
      if (f.stun > 0.05) return CAL.hit;
      if (!f.onGround) return CAL.dash;
      if (B.move === 'parry') return CAL.parry;
      if (B.move === 'vanish') return CAL.vanish;
      if (B.move === 'dash') return CAL.dash;
      if (B.move === 'fan' || B.post > 0 || A.slash > 0) return CAL.throw;
      if (Math.abs(f.vx) > 5) return CAL.run[Math.floor(f.anim * 8) % 2];
      return this.intro > 0 ? CAL.taunt : CAL.idle;
    }
    const o = f.kind === 'ruby' ? 0 : 8;
    if (f.state === 'dying' || f.state === 'dead') return o + (f.state === 'dying' && f.st < 0.25 ? SIS.hit : SIS.down);
    if (f.stun > 0.05) return o + SIS.hit;
    if (!f.onGround) return o + SIS.jump;
    if (B.move === 'shoot') return o + SIS.shoot;
    if (B.move === 'toss' || B.move === 'bundle' || B.post > 0) return o + SIS.throw;
    if (B.move === 'charge' || Math.abs(f.vx) > 5) return o + SIS.run[Math.floor(f.anim * 8) % 2];
    return o + SIS.idle;
  }
}
