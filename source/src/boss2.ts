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
// Ruby's last stand: burning beams off the headframe. A shadow and falling cinders first, then the beam drops and burns.
export interface Beam { x: number; t: number; warn: number; burn: number; hit: Set<Hero>; rot: number }

type Move = 'deadeye' | 'bigbomb' | 'beams' | 'spin' | 'toss' | 'bundle' | 'shoot' | 'charge' | 'fan' | 'dash' | 'parry' | 'vanish' | 'rain' | 'blast' | 'sermon' | 'flock' | 'leap' | 'gatling' | 'punch' | 'grenade' | 'troops';
interface BA { dodge: number; tell: number; move: Move | null; post: number; to: Plat | null; air: boolean; hops: number; burst: number; dashHit: Set<Hero>; vanish: number; parried: number; pose: string; }

export class Boss2 {
  g: Game; kind: string; foes: Foe[] = []; main: Foe; t = 0; intro = 2.6; rage = false; swapT = 9; deadT = 0;
  x0: number; x1: number; high: Plat[] = [];
  pillars: Pillar[] = []; vent = 0; gatCount = 0; phase = 1; minions: Foe[] = [];
  // the sisters' teamwork: a combo every so often (both act together), and the headframe on fire in Ruby's last stand
  comboT = 6; combo = 0; dodges = 0; comboN = 0; beams: Beam[] = []; blaze = false;
  constructor(g: Game, kind: string) {
    this.g = g; this.kind = kind;
    this.x0 = BOSS_X + 40; this.x1 = BOSS_X + VW - 40;
    this.high = g.plats.filter((p) => p.x0 > BOSS_X && p.x1 < BOSS_X + VW && p.y < GROUND - 120 && p.y > GROUND - 230 && p.x1 - p.x0 > 120);
    const mk = (k: string, x: number, plat: Plat | null) => {
      const f = new Foe(k, x, plat ? plat.y : GROUND); f.plat = plat; f.state = 'intro'; f.fade = 0; f.face = -1; f.onGround = true;
      (f as any).b = { dodge: 0, tell: 0, move: null, post: 0, to: null, air: false, hops: 0, burst: 0, dashHit: new Set(), vanish: 0, parried: 0, pose: 'idle' } as BA;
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
  invulnerable(f: Foe) { return f.state === 'intro' || this.B(f).vanish > 0 || this.B(f).dodge > 0; }
  update(dt: number) {
    this.t += dt;
    if (this.intro > 0) {
      this.intro -= dt; for (const f of this.foes) f.fade = Math.min(1, f.fade + dt * 1.5);
      if (this.intro <= 0) for (const f of this.foes) { f.state = 'act'; f.st = 0; }
    }
    if (this.foes.every((f) => f.state === 'dead')) this.deadT += dt;
    this.updPillars(dt); this.updBeams(dt); this.combo = Math.max(0, this.combo - dt);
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
        this.swapT = rnd(8, 10);
        const up = live.find((f) => f.plat), dn = live.find((f) => !f.plat);
        if (up && dn && this.high.length) {
          this.g.msg(up.kind === 'ruby' ? 'YOUR TURN, SIS! COVER ME!' : 'TAG, RUBY! COVER ME!', up.x, up.y - 150, '#ffb070', 1.3);
          this.swap(up, dn);
        }
      }
      // now and then they work a combo together
      if (live.length === 2 && this.combo <= 0) {
        this.comboT -= dt;
        if (this.comboT <= 0 && live.every((f) => !this.B(f).move && f.onGround && f.stun <= 0 && this.B(f).post <= 0)) {
          this.comboT = rnd(10, 13); this.swapT = Math.max(this.swapT, 5); this.startCombo(live);
        }
      }
    }
    // Ruby's last stand: the headframe burns
    if (this.blaze) for (const P of this.high) if (Math.random() < 0.7) this.g.parts.push({ x: rnd(P.x0, P.x1), y: P.y - rnd(0, 20), vx: rnd(-20, 20), vy: rnd(-160, -70), life: rnd(0.3, 0.6), max: 0.6, kind: Math.random() < 0.6 ? 'fire' : 'cinder', s: rnd(4, 8) });
  }
  // the swap: the sister going up throws smoke over you as she goes; the one coming down fires on the way
  swap(up: Foe, dn: Foe) {
    const g = this.g, h = g.nearestHero(dn.x, dn.y);
    if (h) {
      const cx = h.x, sx = dn.x;
      for (let i = 0; i < 6; i++) g.parts.push({ x: sx + rnd(-20, 20), y: GROUND - rnd(10, 60), vx: rnd(-60, 60), vy: rnd(-80, -20), life: rnd(1, 1.6), max: 1.6, kind: 'puff', s: rnd(14, 22), col: '#b8b0ac' });
      g.x.after(0.35, () => {
        for (let i = 0; i < 22; i++) g.parts.push({ x: cx + rnd(-130, 130), y: GROUND - rnd(0, 140), vx: rnd(-50, 50), vy: rnd(-50, 10), life: rnd(1.8, 2.8), max: 2.8, kind: 'puff', s: rnd(22, 36), col: '#b8b0ac' });
        sfx.fireWhoosh(); g.puff(cx, GROUND, '#bdb4b0');
      });
      for (const [i, d] of [[0, 0.18], [1, 0.36], [2, 0.54]] as [number, number][]) g.x.after(d, () => {
        if (up.dead || up.onGround) return; const t = g.nearestHero(up.x, up.y); if (!t) return;
        up.face = t.x > up.x ? 1 : -1; g.foeShoot(up, t, 540, (i - 1) * 0.08, 'bullet', up.y - 80); g.flashAt(up.x + up.face * 60, up.y - 82, up.face, 0, 1.2);
      });
    }
    this.hopTo(up, clamp(up.x + rnd(-200, 200), this.x0 + 60, this.x1 - 60), null);
    const P = this.high[Math.floor(Math.random() * this.high.length)];
    this.hopTo(dn, (P.x0 + P.x1) / 2 + rnd(-30, 30), P);
  }
  // their combos: a lit keg rolled along the ground while dynamite lands where you jump it; or a pincer, one
  // leaps over you and fires from behind while the other bombs the side you'd run to
  startCombo(live: Foe[]) {
    const g = this.g; const h = g.nearestHero(live[0].x, live[0].y); if (!h) return;
    const up = live.find((f) => f.plat) || live[0], dn = live.find((f) => f !== up)!;
    const kind = this.comboN++ % 2; this.combo = 3.2;
    const BU = this.B(up), BD = this.B(dn);
    g.banner = { text: 'SISTER ACT!', sub: kind === 0 ? 'JUMP THE KEG, MIND THE FUSE' : 'PINCER! DON\'T GET CAUGHT IN THE MIDDLE', t: 1.6 }; sfx.bossWhistle();
    if (kind === 0) {
      g.msg('ROLL OUT!', dn.x, dn.y - 150, '#ffb070', 1.1); dn.face = h.x > dn.x ? 1 : -1; BD.post = 0.7; sfx.tell();
      g.x.after(0.45, () => { if (dn.dead) return; g.rollKeg(dn.x + dn.face * 30, dn.face * 330); });
      g.x.after(0.8, () => { if (up.dead) return; const t = g.nearestHero(up.x, up.y); if (!t) return; up.face = t.x > up.x ? 1 : -1; BU.post = 0.4; g.msg('JUMP, DARLIN\'!', up.x, up.y - 150, '#ffb070', 1); g.throwDynamite(up, t); });
    } else {
      const side = h.x > dn.x ? 1 : -1; const tx = clamp(h.x + side * 230, this.x0 + 40, this.x1 - 40);
      g.msg('PINCER!', dn.x, dn.y - 150, '#ffb070', 1); this.hopTo(dn, tx, null); dn.vy -= 160;
      g.x.after(1.05, () => { if (dn.dead || !dn.onGround) return; const t = g.nearestHero(dn.x, dn.y); if (!t) return; dn.face = t.x > dn.x ? 1 : -1; BD.move = 'shoot'; BD.tell = 0; BD.burst = 4; (dn as any).sht = 0; });
      g.x.after(1.2, () => {
        if (up.dead) return; const t = g.nearestHero(up.x, up.y); if (!t) return; up.face = t.x > up.x ? 1 : -1; BU.post = 0.5;
        // the side away from her sister: where you'd run to
        for (const d of [-1, 1]) { const fake = { ...t, x: t.x + d * 110, vx: 0 } as Hero; g.throwDynamite(up, fake); }
      });
    }
  }
  updBeams(dt: number) {
    const g = this.g;
    for (const P of this.beams) {
      const was = P.t; P.t += dt;
      if (P.t < 0) continue;
      if (P.t < P.warn) { if (Math.random() < 0.35) g.parts.push({ x: P.x + rnd(-30, 30), y: GROUND - rnd(300, 420), vx: rnd(-20, 20), vy: rnd(120, 260), life: 1, max: 1, kind: 'cinder', s: 3 }); continue; }
      if (was < P.warn + 0.22 && P.t >= P.warn + 0.22) {
        // it lands
        g.shake = Math.max(g.shake, 7); sfx.boom(); g.dust(P.x, GROUND);
        for (let i = 0; i < 10; i++) g.parts.push({ x: P.x + rnd(-50, 50), y: GROUND - 6, vx: rnd(-220, 220), vy: rnd(-260, -80), life: 0.7, max: 0.7, kind: 'chip', s: rnd(3, 5), g: 900, rot: rnd(0, 6), vr: rnd(-10, 10) });
      }
      if (P.t < P.warn + 0.22) { const k = (P.t - P.warn) / 0.22; g.parts.push({ x: P.x + rnd(-50, 50), y: -60 + (GROUND - 12 + 60) * k * k, vx: rnd(-30, 30), vy: rnd(-200, -80), life: 0.4, max: 0.4, kind: 'fire', s: rnd(8, 12) }); }
      if (P.t >= P.warn + 0.22) {
        if (Math.random() < 0.7) g.parts.push({ x: P.x + rnd(-44, 44), y: GROUND - rnd(4, 14), vx: rnd(-20, 20), vy: rnd(-200, -80), life: rnd(0.3, 0.6), max: 0.6, kind: 'fire', s: rnd(8, 14) });
        for (const h of g.heroes) if (h.alive && !h.out && !P.hit.has(h) && Math.abs(h.x - P.x) < 52 && h.y > GROUND - 70) { P.hit.add(h); g.hurtHero(h, P.x); }
      }
    }
    this.beams = this.beams.filter((P) => P.t < P.warn + 0.22 + P.burn);
  }
  dodge(f: Foe) {
    const g = this.g, A = f as any, B = this.B(f); const h = g.nearestHero(f.x, f.y);
    this.dodges++; A.heat = 0; A.dcd = this.rage ? rnd(0.9, 1.3) : rnd(1.3, 1.9); B.move = null; B.tell = 0; B.dodge = 0.5; A.dodged = true;
    if (Math.random() < 0.45) g.msg(['MISSED ME!', 'TOO SLOW!', 'HA!', 'NOT TODAY!'][Math.floor(Math.random() * 4)], f.x, f.y - 150, '#ffb070', 0.8);
    g.dust(f.x, f.y); sfx.swoosh();
    const other = this.foes.find((o) => o !== f && !o.dead && o.state === 'act');
    if (f.plat) {
      // up top: swap with her sister if she can, else flip along the beam or drop down
      if (other && !this.rage && !other.plat && !this.B(other).move && other.onGround && other.stun <= 0 && this.high.length) { this.swapT = rnd(8, 10); this.swap(f, other); B.dodge = 0.6; return; }
      const P = f.plat; const to = f.x - P.x0 > P.x1 - f.x ? P.x0 + 30 : P.x1 - 30;
      if (Math.abs(to - f.x) > 80 && Math.random() < 0.65) { this.hopTo(f, to, P); }
      else this.hopTo(f, clamp((h ? h.x : f.x) + rnd(-300, 300), this.x0 + 60, this.x1 - 60), null);
      A.spin = 0.4; return;
    }
    // on the ground: a quick flip out of the line of fire, away from you if you're close, else to the open side
    let dir = h ? (Math.abs(h.x - f.x) < 280 ? Math.sign(f.x - h.x) : (Math.random() < 0.5 ? 1 : -1)) : 1; if (!dir) dir = 1;
    if (f.x + dir * 230 > this.x1 - 20 || f.x + dir * 230 < this.x0 + 20) dir = -dir;
    // now and then (and in her fury) she flips right over you instead
    if (h && Math.abs(h.x - f.x) < 260 && (this.rage || Math.random() < 0.3)) { const over = clamp(h.x + Math.sign(h.x - f.x) * 160, this.x0 + 40, this.x1 - 40); this.hopTo(f, over, null); }
    else { f.vx = dir * 560; f.vy = -520; f.onGround = false; f.plat = null; B.to = null; B.air = true; }
    A.spin = 0.45;
  }
  // Garnet's Deadeye: where her shot will go (from the muzzle, at an angle)
  muzzle(f: Foe) { return { x: f.x + f.face * 66, y: f.y - 86 }; }
  hopTo(f: Foe, x: number, P: Plat | null) {
    const B = this.B(f); const ty = P ? P.y : GROUND; const T = 0.75 + Math.abs(ty - f.y) / 900;
    f.vx = (x - f.x) / T; f.vy = (ty - f.y - 0.5 * G * T * T) / T; f.onGround = false; f.plat = null; B.to = P; B.air = true; B.move = null; B.tell = 0;
    f.face = f.vx > 0 ? 1 : -1; sfx.jump();
  }
  // bosses shrug off single shots; enough damage in a row knocks them back a step (a flinch), which also spoils a wind-up
  hurt(f: Foe, d: number) {
    const A = f as any, B = this.B(f);
    // the sisters won't stand and take it: a little fire and they dodge (a flip out of the line of fire, or a swap).
    // A big telegraphed attack is the exception: once she's committed, she stands her ground (that's your window)
    if ((f.kind === 'ruby' || f.kind === 'garnet') && B.move !== 'deadeye' && B.move !== 'bigbomb') {
      A.heat = (A.heat || 0) + d; A.heatT = 1.4;
      if (A.heat >= (this.rage ? 5 : 7) && !(A.dcd > 0) && f.onGround && B.move !== 'charge' && f.stun <= 0) { this.dodge(f); return; }
    }
    if (B.move === 'deadeye' || B.move === 'bigbomb') return;
    if (B.move === 'charge' || B.move === 'dash' || !f.onGround) return;
    A.poise = (A.poise || 0) + d;
    if (A.poise >= (this.rage ? 18 : 14)) { A.poise = 0; f.stun = 0.35; if (B.tell > 0) { B.move = null; B.tell = 0; f.cd = Math.min(f.cd, 0.6); } }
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
      this.combo = 0;
      if (other) {
        this.rage = true; other.hp = Math.min(FOE[other.kind].hp, other.hp + 12);
        g.msg(f.kind === 'ruby' ? 'RUBY!! YOU\'LL PAY FOR THAT!' : 'GARNET!! NOW I\'M MAD!', other.x, other.y - 160, '#ff5a3a', 2.2);
        g.banner = { text: 'SHE\'S FURIOUS!', sub: 'ONE SISTER DOWN', t: 2 }; sfx.bossWhistle(); g.slowmo = 0.8;
      } else { g.banner = { text: 'THE ASHFORD SISTERS', sub: 'BROUGHT IN  +$8,000', t: 3 }; this.beams = []; this.blaze = false; }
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
    const k = this.rage ? 0.55 : f.kind === 'ruby' || f.kind === 'garnet' ? 0.82 : f.kind === 'calavera' && f.hp < FOE.calavera.hp * 0.5 ? 0.72 : f.kind === 'ezekiel' || f.kind === 'thorne' ? [1, 1, 0.8, 0.62][this.phase] : 1; // cooldown scale
    B.post = Math.max(0, B.post - dt); B.vanish = Math.max(0, B.vanish - dt); B.dodge = Math.max(0, B.dodge - dt);
    { const A = f as any; if (A.dcd > 0) A.dcd -= dt; if (A.heatT > 0) { A.heatT -= dt; if (A.heatT <= 0) A.heat = 0; } }
    { const A = f as any; for (const key of ['preach', 'reload', 'slash']) if (A[key] > 0) A[key] -= dt; }
    // airborne (hops and jumps)
    if (!f.onGround) {
      { const A = f as any; if (A.spin > 0) { A.spin -= dt; f.face = Math.floor(A.spin * 16) % 2 ? 1 : -1; } }
      f.vy += G * dt; f.x += f.vx * dt; f.y += f.vy * dt;
      const ty = B.to ? B.to.y : GROUND;
      if (f.vy > 0 && f.y >= ty) { f.y = ty; f.vy = 0; f.vx = 0; f.onGround = true; f.plat = B.to; B.air = false; g.dust(f.x, f.y); sfx.land(); f.cd = Math.min(f.cd, (f as any).dodged ? 0.3 : 0.8 * k); (f as any).dodged = false; if ((f as any).slam) { (f as any).slam = false; this.slam(f); B.post = 0.5; } }
      f.x = clamp(f.x, this.x0, this.x1); return;
    }
    if (f.stun > 0) { f.vx = 0; return; }
    if (B.vanish > 0) return;
    if (f.kind === 'thorne' && this.vent > 0) { f.vx = 0; return; }
    if (!B.move) f.face = h.x > f.x ? 1 : -1;
    // the move under way: a wind-up (tell), then the action
    if (B.move) {
      if (B.tell > 0) {
        B.tell -= dt; f.vx = 0;
        // Garnet scrapes her boot before a charge: dust kicked back behind her
        const A = f as any;
        // Deadeye: the sight tracks you, then locks for a beat before the shot
        if (B.move === 'deadeye') { if (B.tell > 0.38) { const m = this.muzzle(f); A.aimA = Math.atan2(h.y - 62 - m.y, h.x - m.x); } else if (!A.locked) { A.locked = true; sfx.tell(); } }
        // the big bundle: fuse sparks over her head
        if (B.move === 'bigbomb' && Math.random() < 0.8) g.parts.push({ x: f.x + f.face * 10 + rnd(-6, 6), y: f.y - 150 + f.popY, vx: rnd(-60, 60), vy: rnd(-120, -40), life: 0.35, max: 0.35, kind: 'spark', s: 2 });
        if (B.move === 'charge' && Math.random() < 0.6) g.parts.push({ x: f.x - f.face * rnd(10, 30), y: GROUND - 4, vx: -f.face * rnd(80, 200), vy: rnd(-120, -40), life: 0.5, max: 0.5, kind: 'puff', s: rnd(6, 10), col: '#c99a62' });
        if (B.tell <= 0) this.act(f, h, B); return;
      }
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
    if (this.combo > 0 && f.kind !== 'calavera' && this.kind === 'sisters') return;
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
      // on her own, each sister heads for her ground: Ruby back up the headframe, Garnet down into the yard
      if (this.rage && f.kind === 'garnet' && up) { this.hopTo(f, clamp(h.x + rnd(-260, 260), this.x0 + 60, this.x1 - 60), null); f.cd = 0.5; return; }
      if (this.rage && f.kind === 'ruby' && !up && this.high.length && Math.random() < 0.6) { const P = this.high[0]; this.hopTo(f, (P.x0 + P.x1) / 2, P); f.cd = 0.5; return; }
      m = up ? (this.rage && r < 0.5 ? 'bundle' : 'toss') : r < 0.45 ? 'shoot' : r < 0.75 ? 'toss' : this.rage ? 'bundle' : 'charge';
      if (m === 'charge' && Math.abs(h.x - f.x) < 140) m = 'shoot';
      // the big telegraphed attacks: Garnet's Deadeye (a sight line tracks you, locks, then one heavy shot down it) and
      // Ruby's giant bundle (the blast zone shows on the ground before she even throws)
      if (this.combo <= 0 && Math.random() < (this.rage ? 0.3 : 0.25)) m = f.kind === 'garnet' && !up ? 'deadeye' : f.kind === 'ruby' ? 'bigbomb' : m;
      // the last stand: Ruby sets the headframe alight and brings it down on you; Garnet spins and fires all round
      if (this.rage && Math.random() < 0.38) m = f.kind === 'ruby' ? 'beams' : up ? m : 'spin';
      B.tell = m === 'deadeye' ? 1.15 : m === 'bigbomb' ? 1.3 : m === 'charge' ? 0.75 : m === 'bundle' ? 0.55 : m === 'beams' ? 0.7 : m === 'spin' ? 0.55 : 0.42;
      if (m === 'beams') g.msg(this.blaze ? 'IT ALL COMES DOWN!' : 'IF I GO, IT ALL BURNS!', f.x, f.y - 160, '#ff5a3a', 1.3);
      if (m === 'spin') g.msg('DANCE FOR ME!', f.x, f.y - 160, '#ff5a3a', 1.1);
      if (m === 'deadeye') { g.msg('DEADEYE...', f.x, f.y - 160, '#ff5a3a', 1.1); const A = f as any; A.locked = false; const mz = this.muzzle(f); A.aimA = Math.atan2(h.y - 62 - mz.y, h.x - mz.x); }
      if (m === 'bigbomb') { g.msg('SAY GOODBYE!', f.x, f.y - 160, '#ff5a3a', 1.2); (f as any).bx = clamp(h.x + h.vx * 0.3, this.x0 + 40, this.x1 - 40); }
      f.cd = rnd(1.4, 2.2) * k;
    }
    B.move = m; f.vx = 0; sfx.tell();
  }
  // the move goes off
  act(f: Foe, h: Hero, B: BA) {
    const g = this.g;
    switch (B.move) {
      case 'toss': g.throwDynamite(f, h); B.post = 0.35; B.move = null; break;
      case 'deadeye': {
        const A = f as any, m = this.muzzle(f), a = A.aimA ?? 0;
        g.bullets.push({ x: m.x, y: m.y, vx: Math.cos(a) * 1500, vy: Math.sin(a) * 1500, life: 1, dmg: 2, pierce: false, foe: true, kind: 'bullet', hit: new Set(), r: 8, t: 0 });
        sfx.shotgun(); g.shake = Math.max(g.shake, 8); g.flashAt(m.x, m.y, f.face, 0, 2.6); A.locked = false; B.post = 0.5; B.move = null; break;
      }
      case 'bigbomb': {
        const A = f as any; const fake = { ...h, x: A.bx, vx: 0, plat: null } as unknown as Hero; g.throwDynamite(f, fake);
        const b = g.bullets[g.bullets.length - 1] as any; b.big = true; b.mx = A.bx; b.my = GROUND; b.fuse = 1.4;
        B.post = 0.5; B.move = null; break;
      }
      case 'beams': {
        this.blaze = true; sfx.fireWhoosh(); g.shake = Math.max(g.shake, 5);
        const xs = [h.x + h.vx * 0.4]; for (let i = 1; i < 4; i++) xs.push(h.x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * rnd(150, 200));
        xs.forEach((x, i) => this.beams.push({ x: clamp(x, this.x0 + 30, this.x1 - 30), t: -i * 0.4, warn: 0.9, burn: 1.0, hit: new Set(), rot: rnd(-0.25, 0.25) }));
        B.post = 0.6; B.move = null; break;
      }
      case 'spin': {
        // up into the air, spinning, and two rings of shots all round
        f.vy = -780; f.onGround = false; f.plat = null; B.to = null; B.air = true; (f as any).spin = 0.75; B.move = null; sfx.jump();
        for (const [d, off] of [[0.28, 0], [0.46, 0.5]] as [number, number][]) g.x.after(d, () => {
          if (f.dead) return; const n = 14;
          for (let i = 0; i < n; i++) { const a = ((i + off) / n) * Math.PI * 2; g.bullets.push({ x: f.x + Math.cos(a) * 30, y: f.y - 80 + Math.sin(a) * 30, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, life: 1.6, dmg: 1, pierce: false, foe: true, kind: 'bullet', hit: new Set(), r: 6, t: 0 }); }
          sfx.shotgun(); g.flashAt(f.x, f.y - 80, 1, 0, 2); g.shake = Math.max(g.shake, 4);
        });
        break;
      }
      case 'bundle': {
        // three sticks at once, spread round the target
        for (const dx of [-120, 0, 120]) { const fake = { ...h, x: h.x + dx, vx: 0 } as Hero; g.throwDynamite(f, fake); }
        g.msg('CATCH!', f.x, f.y - 150, '#ffb070', 0.9); B.post = 0.5; B.move = null; break;
      }
      case 'shoot': B.burst = this.rage ? 6 : 4; (f as any).sht = 0; break;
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
      A.sht -= dt; if (A.sht <= 0 && B.burst > 0) { g.foeShoot(f, h, 600); B.burst--; A.sht = 0.15; }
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
    if (B.move === 'shoot' || B.move === 'deadeye') return o + SIS.shoot;
    if (B.move === 'toss' || B.move === 'bundle' || B.move === 'beams' || B.move === 'bigbomb' || B.post > 0) return o + SIS.throw;
    if (B.move === 'charge' || Math.abs(f.vx) > 5) return o + SIS.run[Math.floor(f.anim * 8) % 2];
    return o + SIS.idle;
  }
}
