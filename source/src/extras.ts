// v9 gameplay: weapon pickups, style combo, bounty outlaws, pistol-whip + counter, new outlaw types (shield man,
// lasso man, Gatling cart, rooftop sniper), explosive powder kegs + falling signs, co-op revive and team-ups,
// difficulty, and the numbers behind the end-of-stage grade.
import type { Game, Hero, Foe, Bullet } from './game';
import { isBoss } from './game';
import { GROUND, STAGE } from './level';
import * as sfx from './audio';

const VW = 960;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- difficulty
export const DIFFS = [
  { name: 'EASY', rate: 0.72, bspd: 0.85, hp: 5, conts: 99, note: 'SLOWER OUTLAWS, 5 HEARTS, ENDLESS CONTINUES' },
  { name: 'NORMAL', rate: 1, bspd: 1, hp: 4, conts: 5, note: 'THE WAY THE TERRITORY INTENDED' },
  { name: 'HARD', rate: 1.3, bspd: 1.15, hp: 3, conts: 2, note: 'FASTER, MEANER OUTLAWS, 3 HEARTS, 2 CONTINUES' },
];

// ---------------------------------------------------------------- weapons
export type Weapon = '' | 'scatter' | 'repeater' | 'dynb';
export const WEAPONS: Record<Exclude<Weapon, ''>, { name: string; ammo: number; gap: number; col: string }> = {
  scatter: { name: 'SCATTERGUN', ammo: 12, gap: 0.42, col: '#ff9a4a' },
  repeater: { name: 'REPEATER', ammo: 30, gap: 0.12, col: '#7ad6ff' },
  dynb: { name: 'DYNAMITE', ammo: 6, gap: 0.55, col: '#ff5a4a' },
};

// ---------------------------------------------------------------- bounty outlaws
export const BOUNTIES: Record<string, { name: string; kind: string; reward: number; hp: number }> = {
  kid: { name: 'QUICKFOOT KID', kind: 'knife', reward: 2500, hp: 7 },
  sal: { name: 'SNAKE-EYE SAL', kind: 'rifle', reward: 2000, hp: 9 },
  jim: { name: 'BIG JIM BURROWS', kind: 'brute', reward: 3000, hp: 26 },
  // stage 2, Blackpowder Ridge
  dusty: { name: 'DUSTY McGRAW', kind: 'bomb', reward: 2500, hp: 9 },
  pete: { name: 'PICKAXE PETE', kind: 'brute', reward: 3000, hp: 28 },
  lou: { name: 'LUCKY LOU', kind: 'rifle', reward: 2500, hp: 10 },
  // stage 3, Mission del Rosario
  sombra: { name: 'LA SOMBRA', kind: 'knife', reward: 3000, hp: 9 },
  morrow: { name: 'DOC MORROW', kind: 'rifle', reward: 3000, hp: 11 },
  toro: { name: 'EL TORO', kind: 'brute', reward: 3500, hp: 30 },
  // stage 4, Salvation Crossing
  deacon: { name: 'DEACON GRIMES', kind: 'rifle', reward: 3500, hp: 12 },
  hank: { name: 'HELLFIRE HANK', kind: 'knife', reward: 3500, hp: 10 },
  bertha: { name: 'BIG BERTHA', kind: 'brute', reward: 4000, hp: 32 },
  // stage 5, Ironhand Railhead
  krupp: { name: 'SERGEANT KRUPP', kind: 'brute', reward: 4500, hp: 36 },
  silk: { name: 'SILK WINTERS', kind: 'rifle', reward: 4000, hp: 13 },
  rook: { name: 'ROOK', kind: 'knife', reward: 4000, hp: 11 },
};

export interface Keg { x: number; y: number; hp: number; dead: boolean; hitT: number }
interface Later { t: number; fn: () => void }

export class Extras {
  g: Game; D = DIFFS[1]; diff = 1;
  kegs: Keg[] = [];
  later: Later[] = [];
  stats = { shots: 0, hits: 0, taken: 0, folk: 0, bounties: 0, bountyMiss: 0, bonus: 0 };
  bounty: { key: string; f: Foe; t: number } | null = null; bountyLog: { key: string; res: 'caught' | 'gone' }[] = [];
  constructor(g: Game, diff: number) {
    this.g = g; this.diff = diff; this.D = DIFFS[diff];
    // red powder kegs along the street: two shots and they go up, taking any outlaws nearby with them
    for (const x of g.stage > 1 && STAGE.kegs ? STAGE.kegs : [1250, 2300, 3420, 4560]) this.kegs.push({ x, y: GROUND - 26, hp: 2, dead: false, hitT: 0 });
  }
  after(t: number, fn: () => void) { this.later.push({ t, fn }); }

  update(dt: number) {
    const g = this.g;
    for (const l of this.later) { l.t -= dt; if (l.t <= 0) l.fn(); }
    this.later = this.later.filter((l) => l.t > 0);
    for (const k of this.kegs) k.hitT = Math.max(0, k.hitT - dt);
    for (const h of g.heroes) {
      h.comboT -= dt; if (h.comboT <= 0 && h.combo) { if (h.combo >= 8) g.msg('COMBO x' + h.combo + ' ENDS', h.x, h.y - 150, '#c9a080', 1); h.combo = 0; }
      if (h.state === 'downed') this.updDowned(h, dt);
    }
    // bounty: rides off if you take too long
    const B = this.bounty;
    if (B) {
      B.t -= dt;
      if (B.f.dead || B.f.state === 'gone') {
        if (B.f.dead) { this.stats.bounties++; this.bountyLog.push({ key: B.key, res: 'caught' }); } else { this.stats.bountyMiss++; this.bountyLog.push({ key: B.key, res: 'gone' }); }
        this.bounty = null;
      } else if (B.t <= 0 && B.f.state !== 'flee') { B.f.state = 'flee'; B.f.fixed = false; B.f.plat = null; g.msg(BOUNTIES[B.key].name + ' IS GETTING AWAY!', B.f.x, B.f.y - 150, '#ff6a6a', 1.6); sfx.bossWhistle(); }
    }
  }

  // ------------------------------------------------------------ 1. weapons
  fire(h: Hero, m: { x: number; y: number }, vx: number, vy: number): boolean {
    if (!h.weapon) return false;
    const g = this.g, W = WEAPONS[h.weapon];
    if (h.weapon === 'scatter') {
      for (const a of [-0.3, -0.15, 0, 0.15, 0.3]) {
        const aa = a + rnd(-0.04, 0.04); const c = Math.cos(aa), s = Math.sin(aa); const sp = 1200 * rnd(0.92, 1.08);
        g.bullets.push({ x: m.x, y: m.y, vx: (vx * c - vy * s) * sp, vy: (vx * s + vy * c) * sp, life: 0.34, dmg: 1, pierce: false, foe: false, kind: 'pellet3', hit: new Set(), owner: h, r: 7, t: 0 });
      }
      g.flashAt(m.x, m.y, vx, vy, 2.1); g.shake = Math.max(g.shake, 6); sfx.shotgun(); h.recoil = 1;
      if (h.onGround && Math.abs(vy) < 0.5) h.x -= h.face * 6;
    } else if (h.weapon === 'repeater') {
      g.bullets.push({ x: m.x, y: m.y, vx: vx * 1700, vy: vy * 1700, life: 0.7, dmg: 2, pierce: true, foe: false, kind: 'rep', hit: new Set(), owner: h, r: 7, t: 0 });
      g.flashAt(m.x, m.y, vx, vy, 1.3); sfx.rifle(); g.shell(h.x, h.y - 70, -h.face);
    } else {
      // a lit stick, lobbed in an arc; goes off on an outlaw or when the fuse runs out
      const up = vy < -0.5 ? -900 : vy > 0.5 ? 100 : -420; const fwd = vy < -0.5 ? 160 : 560;
      g.bullets.push({ x: m.x, y: m.y, vx: h.face * fwd + h.vx * 0.4, vy: up, life: 4, dmg: 0, pierce: false, foe: false, kind: 'hdyn', hit: new Set(), owner: h, r: 9, t: 0, grav: 1500, fuse: 1.1 });
      sfx.fuse();
    }
    this.stats.shots++;
    h.fireCd = W.gap; h.firing = 0.3;
    h.ammo--;
    if (h.ammo <= 0) { g.msg('OUT OF AMMO', h.x, h.y - 140, '#c9a080', 1); h.weapon = ''; }
    return true;
  }
  giveWeapon(h: Hero, w: Exclude<Weapon, ''>) {
    h.weapon = w; h.ammo = WEAPONS[w].ammo;
    this.g.msg(WEAPONS[w].name + '!', h.x, h.y - 140, WEAPONS[w].col, 1.2); sfx.rack();
  }
  dropWeapon(x: number, y: number, w?: Exclude<Weapon, ''>) {
    const list: Exclude<Weapon, ''>[] = ['scatter', 'repeater', 'dynb'];
    const k = w || list[Math.floor(Math.random() * 3)];
    this.g.pickups.push({ x, y, vy: -340, kind: 'gun', val: list.indexOf(k), t: 0, onGround: false });
  }

  // ------------------------------------------------------------ 2. style combo
  mult(h: Hero) { return Math.min(4, 1 + Math.floor(h.combo / 5) * 0.5); }
  onKill(h: Hero) {
    h.combo++; h.comboT = 3.2;
    if (h.combo % 5 === 0) { this.g.msg('COMBO x' + this.mult(h).toFixed(1), h.x, h.y - 160, '#ffd36b', 1.1); sfx.chime('menuOk'); }
    h.pips = Math.min(3, h.pips + 0.04 * Math.floor(h.combo / 5));
  }
  onHurt(h: Hero) {
    if (h.combo >= 5) this.g.msg('COMBO BROKEN', h.x, h.y - 150, '#ff6a6a', 1);
    h.combo = 0; h.comboT = 0; this.stats.taken++;
  }

  // ------------------------------------------------------------ 3. bounties
  makeBounty(f: Foe, key: string) {
    const B = BOUNTIES[key]; const A = f as any;
    A.bounty = key; f.hp = B.hp; f.scale = 1.12;
    this.bounty = { key, f, t: 32 };
    this.g.msg('WANTED: ' + B.name, this.g.camX + VW / 2, 120, '#ff4a3a', 2.2); sfx.bossWhistle();
  }

  // ------------------------------------------------------------ 4. pistol-whip and the knife counter
  melee(h: Hero): boolean {
    const g = this.g;
    let best: Foe | null = null, bd = 1e9;
    for (const f of g.foes) {
      if (f.dead || isBoss(f) || f.kind === 'rider' || f.kind === 'gatling' || f.state === 'window' || f.state === 'door' || f.fade < 0.5) continue;
      const dx = (f.x - h.x) * h.face; const dy = Math.abs(f.y - h.y);
      const reach = f.kind === 'knife' ? 78 : 58;
      if (dx > -12 && dx < reach && dy < 50 && dx < bd) { bd = dx; best = f; }
    }
    if (!best) return false;
    const A = best as any;
    const counter = best.kind === 'knife' && (A.leap || A.post > 0 || Math.abs(best.vx) > 60);
    h.firing = 0.22; h.fireCd = 0.28; h.recoil = 0.6;
    if (counter) {
      g.hitFoe(best, 99, h, h.face * 420); g.slowmo = Math.max(g.slowmo, 0.35); g.shake = 8;
      g.msg('COUNTER!', h.x, h.y - 150, '#7affb0', 1.1); h.score += 300; sfx.longshot();
    } else {
      g.hitFoe(best, best.kind === 'shield' ? 2 : 3, h, h.face * 340); if (!best.dead) { best.stun = 0.6; best.vx = h.face * 260; }
      if (best.kind === 'shield') A.door = Math.max(0, (A.door ?? 8) - 3);
      g.msg('WHAP!', best.x, best.y - 120, '#ffd36b', 0.6); sfx.knock(); g.shake = 5;
    }
    g.spark(best.x - h.face * 10, best.y - 70, 5); g.freeze = Math.max(g.freeze, 0.06);
    return true;
  }

  // ------------------------------------------------------------ 5. new outlaws
  // returns true when it handled the foe's whole update
  updFoe(f: Foe, h: Hero, dt: number): boolean {
    const g = this.g, A = f as any;
    if (A.bounty && f.state === 'flee') {
      f.face = 1; f.vx = 420; f.x += f.vx * dt; f.anim += dt; if (f.y < GROUND) f.y = Math.min(GROUND, f.y + 700 * dt); f.fade = Math.max(0, f.fade - dt * 0.4);
      if (f.x > g.camX + VW + 80) f.state = 'gone';
      return true;
    }
    if (f.kind === 'shield') return this.updShield(f, h, dt);
    if (f.kind === 'lasso') return this.updLassoMan(f, h, dt);
    if (f.kind === 'gatling') return this.updGatling(f, h, dt);
    if (f.kind === 'sniper') return this.updSniper(f, h, dt);
    // bounty extras on normal kinds
    if ((A.bounty === 'kid' || A.bounty === 'sombra' || A.bounty === 'hank' || A.bounty === 'rook') && f.onGround && Math.abs(f.vx) > 0) f.x += f.vx * dt * 0.6;
    return false;
  }
  walkTo(f: Foe, h: Hero, want: number, speed: number, dt: number) {
    const dx = h.x - f.x; f.face = dx > 0 ? 1 : -1;
    if (Math.abs(dx) > want + 30) f.vx = Math.sign(dx) * speed; else if (Math.abs(dx) < want - 90) f.vx = -Math.sign(dx) * speed * 0.7; else f.vx = 0;
    f.x += f.vx * dt;
    const lo = this.g.camX + 30, hi = this.g.camX + VW - 30; if (f.st > 1.5) f.x = Math.max(lo, Math.min(hi, f.x));
  }
  updShield(f: Foe, h: Hero, dt: number) {
    const A = f as any; A.door ??= 8;
    if (A.door > 0) this.walkTo(f, h, 230, 70, dt); else this.walkTo(f, h, 300, 90, dt);
    f.cd -= dt * this.D.rate;
    const onScreen = f.x > this.g.camX && f.x < this.g.camX + VW;
    if (f.cd <= 0.5 && f.cd > 0 && !A.peek) { A.peek = 0.8; }
    if (A.peek) { A.peek -= dt; f.vx = 0; if (A.peek <= 0.3 && !A.shot && onScreen) { A.shot = true; this.g.foeShoot(f, h, 380 * this.D.bspd, 0, 'bullet', f.y - 92); } if (A.peek <= 0) { A.peek = 0; A.shot = false; f.cd = rnd(1.8, 2.6); } }
    return true;
  }
  // shots from in front land on the door (unless he's leaning out to fire); from above or behind they get through
  blocked(f: Foe, b: Bullet): boolean {
    if (f.kind !== 'shield') return false;
    const A = f as any; if (!(A.door > 0) || A.peek > 0.05) return false;
    const fromFront = Math.sign(b.vx) === -f.face && Math.abs(b.vy) < Math.abs(b.vx) * 0.9;
    if (!fromFront) return false;
    A.door -= b.kind === 'long' || b.kind === 'rep' ? 2 : 1; A.doorHit = 0.12;
    const g = this.g; g.spark(b.x, b.y, 2); sfx.wood(false);
    for (let i = 0; i < 2; i++) g.parts.push({ x: b.x, y: b.y, vx: rnd(-140, 140) - Math.sign(b.vx) * 60, vy: rnd(-220, -60), life: 0.6, max: 0.6, kind: 'chip', s: rnd(2, 4), g: 1200, rot: 0, vr: rnd(-10, 10) });
    if (A.door <= 0) { this.breakDoor(f); }
    return true;
  }
  breakDoor(f: Foe) {
    const g = this.g, A = f as any; A.door = 0; A.broke = 0.5; f.stun = 0.5; sfx.wood(true); g.shake = Math.max(g.shake, 5);
    g.msg('DOOR\'S DOWN!', f.x, f.y - 140, '#ffd36b', 1);
    for (let i = 0; i < 10; i++) g.parts.push({ x: f.x + f.face * 20 + rnd(-14, 14), y: f.y - rnd(20, 100), vx: rnd(-240, 240), vy: rnd(-380, -100), life: rnd(0.6, 1), max: 1, kind: 'plank', s: rnd(5, 10), g: 1300, rot: rnd(0, 6), vr: rnd(-12, 12) });
  }
  updLassoMan(f: Foe, h: Hero, dt: number) {
    const A = f as any; const g = this.g;
    if (!A.wind) this.walkTo(f, h, 250, 150, dt);
    f.cd -= dt * this.D.rate;
    const dx = Math.abs(h.x - f.x);
    if (f.cd <= 0 && !A.wind && dx < 420 && f.x > g.camX && f.x < g.camX + VW) { A.wind = 0.8; f.vx = 0; g.msg('!', f.x, f.y - 140, '#ff4a3a', 0.6); }
    if (A.wind) {
      A.wind -= dt; f.vx = 0; f.face = h.x > f.x ? 1 : -1;
      if (A.wind <= 0) {
        A.wind = 0; A.post = 0.4; f.cd = rnd(2.4, 3.2);
        const mx = f.x + f.face * 20, my = f.y - 110; const tx = h.x, ty = h.y - 60; const d = Math.hypot(tx - mx, ty - my) || 1;
        g.bullets.push({ x: mx, y: my, vx: (tx - mx) / d * 640 * this.D.bspd, vy: (ty - my) / d * 640 * this.D.bspd, life: 0.75, dmg: 1, pierce: false, foe: true, kind: 'rope', hit: new Set(), r: 14, t: 0, ox: mx, oy: my, from: f } as any);
        sfx.lasso();
      }
    }
    if (A.post) A.post = Math.max(0, A.post - dt);
    return true;
  }
  // a rope that catches you drags you towards him
  roped(h: Hero, b: any) {
    const f: Foe | undefined = b.from; if (!f || f.dead) return;
    h.vx = Math.sign(f.x - h.x) * 520; h.vy = -260;
    this.g.msg('ROPED!', h.x, h.y - 140, '#ff9a5a', 0.9);
  }
  updGatling(f: Foe, h: Hero, dt: number) {
    const A = f as any; const g = this.g; f.vx = 0; f.face = -1; if (h.x > f.x) f.face = 1;
    const onScreen = f.x > g.camX + 20 && f.x < g.camX + VW - 20;
    if (!onScreen) return true;
    f.cd -= dt * this.D.rate;
    if (f.cd <= 0 && !A.spin && !A.burst) { A.spin = 1.0; g.msg('GATLING!', f.x, f.y - 140, '#ff4a3a', 0.9); sfx.creakBig(); }
    if (A.spin) { A.spin -= dt; if (Math.random() < 0.4) g.parts.push({ x: f.x + f.face * 60, y: f.y - 70, vx: rnd(-20, 20), vy: rnd(-50, -20), life: 0.4, max: 0.4, kind: 'smoke', s: 6 }); if (A.spin <= 0) { A.spin = 0; A.burst = 1.5; A.ang = 0; A.gap = 0; } }
    if (A.burst) {
      A.burst -= dt; A.gap -= dt;
      if (A.gap <= 0) {
        A.gap = 0.075;
        // sweeps from low to chest height and back
        const k = Math.sin((1.5 - A.burst) / 1.5 * Math.PI);
        const mx = f.x + f.face * 68, my = f.y - 62; const e = 0.02 + k * 0.3; const a = f.face > 0 ? -e : Math.PI + e;
        g.bullets.push({ x: mx, y: my, vx: Math.cos(a) * 560 * this.D.bspd, vy: Math.sin(a) * 560 * this.D.bspd, life: 2, dmg: 1, pierce: false, foe: true, kind: 'bullet', hit: new Set(), r: 5, t: 0 });
        g.flashAt(mx, my, f.face, 0, 1.2); sfx.foeShot(); A.flashF = 0.05;
      }
      A.flashF = Math.max(0, (A.flashF || 0) - dt);
      if (A.burst <= 0) { A.burst = 0; f.cd = rnd(2.2, 3) ; }
    }
    return true;
  }
  updSniper(f: Foe, h: Hero, dt: number) {
    const A = f as any; const g = this.g; f.vx = 0; f.face = h.x > f.x ? 1 : -1;
    const onScreen = f.x > g.camX + 10 && f.x < g.camX + VW - 10; if (!onScreen) return true;
    f.cd -= dt * this.D.rate;
    if (f.cd <= 0 && !A.glint) { A.glint = 1.1; A.tx = h.x; A.ty = h.y - 60; sfx.blip(); }
    if (A.glint) {
      A.glint -= dt; A.tx += (h.x - A.tx) * Math.min(1, dt * 2.5); A.ty += (h.y - 60 - A.ty) * Math.min(1, dt * 2.5);
      if (A.glint <= 0) {
        A.glint = 0; f.cd = rnd(2.8, 3.6);
        const mx = f.x + f.face * 84, my = f.y - 30; const d = Math.hypot(A.tx - mx, A.ty - my) || 1;
        g.bullets.push({ x: mx, y: my, vx: (A.tx - mx) / d * 1150 * this.D.bspd, vy: (A.ty - my) / d * 1150 * this.D.bspd, life: 1.4, dmg: 1, pierce: false, foe: true, kind: 'bullet', hit: new Set(), r: 5, t: 0 });
        g.flashAt(mx, my, Math.sign(A.tx - mx), 0, 1.4); sfx.rifle();
      }
    }
    return true;
  }

  // ------------------------------------------------------------ 6. powder kegs
  bullet(b: Bullet, ox: number): boolean {
    if (b.foe || b.kind === 'hdyn') return false;
    for (const k of this.kegs) {
      if (k.dead) continue;
      if (b.y > k.y - 68 && b.y < k.y + 4 && Math.min(ox, b.x) < k.x + 26 && Math.max(ox, b.x) > k.x - 26) {
        k.hp--; k.hitT = 0.15; this.g.spark(b.x, b.y, 2); sfx.wood(false);
        if (k.hp <= 0) this.blowKeg(k, b.owner);
        return !b.pierce;
      }
    }
    return false;
  }
  blowKeg(k: Keg, by?: Hero) {
    k.dead = true; const g = this.g;
    g.boom(k.x, k.y - 32, 1.6, true, by);
    g.msg('KA-BOOM!', k.x, k.y - 120, '#ff9a4a', 1.2);
    for (const o of this.kegs) if (!o.dead && Math.abs(o.x - k.x) < 140) this.after(0.25, () => { if (!o.dead) this.blowKeg(o, by); });
  }

  // ------------------------------------------------------------ 7. co-op: downed, not out
  canDown(h: Hero) { return this.g.heroes.some((o) => o !== h && o.alive && !o.out && o.state !== 'downed') && !(this.g.bf && this.g.bf.chase && h.y > GROUND - 10 && !h.plat && false); }
  down(h: Hero) {
    h.state = 'downed'; h.st = 0; h.downT = 8; h.reviveT = 0; h.hp = 0; h.vx = 0; h.inv = 0.5; h.swing = null; h.lasso = null; h.ladder = null; h.weapon = '';
    this.g.msg(h.def.name + ' IS DOWN! HELP!', h.x, h.y - 150, '#ff5a5a', 1.6);
  }
  updDowned(h: Hero, dt: number) {
    const g = this.g; h.downT -= dt;
    const pal = g.heroes.find((o) => o !== h && o.alive && !o.out && o.state !== 'downed' && Math.abs(o.x - h.x) < 70 && Math.abs(o.y - h.y) < 60);
    if (pal) h.reviveT += dt; else h.reviveT = Math.max(0, h.reviveT - dt * 0.5);
    if (h.reviveT >= 1.1) {
      h.state = 'normal'; h.hp = 2; h.inv = 2.2; h.downT = 0; h.reviveT = 0;
      g.msg('BACK ON YOUR FEET!', h.x, h.y - 150, '#7affb0', 1.4); sfx.coinIn();
      if (pal) { pal.score += 250; h.score += 0; }
      return;
    }
    if (h.downT <= 0) { h.state = 'normal'; h.hp = 0; g.killHero(h, h.x - h.face); }
  }
  // a lassoed outlaw shot by the other partner: double damage and a bonus for both
  teamHit(f: Foe, by: Hero | undefined, dmg: number) {
    const A = f as any; if (!by || f.state !== 'yanked' || !A.yanker || A.yanker === by) return dmg;
    if (!A.teamed) { A.teamed = true; this.g.msg('TEAMWORK! +$500', f.x, f.y - 140, '#7affb0', 1.3); by.score += 500; A.yanker.score += 500; sfx.chime('menuOk'); }
    return dmg * 2;
  }
}
