import { VW, VH, HEROES, HeroDef } from './defs';
import { ART, AtlasX } from './assets';
import { drawFrame, drawFrameX, silhouette } from './sprites';
import { Pad, blankPad, rumble } from './input';
import { GROUND, BUILD, STREET, WAVES, LEVEL_END, BOSS_X, Spawn, COVER, STAGE, setStage } from './level';
import { Boss2, BOSS2_KINDS } from './boss2';
import * as sfx from './audio';
import { Life } from './life';
import { BossFight } from './boss';
import { Extras, Weapon, BOUNTIES } from './extras';
import { Saloon } from './saloon';

export interface Plat { x0: number; x1: number; y: number }
export interface Ladder { x: number; y0: number; y1: number; drawn: boolean }
export interface Hook { x: number; y: number }
export interface Cover { x: number; w: number; h: number; hp: number; max: number; frame: number; s: number; plat: Plat; hitT: number; at?: string }
export interface Bld { key: string; x: number; y: number; w: number; h: number; s: number; frame: number; at?: string; doors: number[]; windows: Hook[]; roofY: number; hidden?: boolean }

const G = 1900;
export const RIDE_K = 0.82; // the hunters' horses are drawn at this scale so they match the outlaw riders
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface Bullet { x: number; y: number; vx: number; vy: number; life: number; dmg: number; pierce: boolean; foe: boolean; kind: string; hit: Set<any>; owner?: Hero; r: number; t: number; grav?: number; fuse?: number; bounced?: boolean }
interface Part { x: number; y: number; vx: number; vy: number; life: number; max: number; kind: string; s: number; col?: string; rot?: number; vr?: number; text?: string; g?: number }
export interface Pickup { x: number; y: number; vy: number; kind: 'money' | 'pip' | 'heart' | 'gun' | 'range'; val: number; t: number; onGround: boolean }

// ---------------------------------------------------------------- heroes
export class Hero {
  def: HeroDef; at: AtlasX; x: number; y: number; vx = 0; vy = 0; face = 1; onGround = true; plat: Plat | null = null;
  state = 'normal'; st = 0; hp = 4; maxHp = 4; lives = 3; inv = 2; fireCd = 0; pips = 2; score = 0; anim = 0; alive = true; out = false;
  longR = false; // LONG BARREL pickup: extends the shot range until the life is lost
  aimX = 1; aimY = 0; kneelL = false; kneelT = 0; recoil = 0; rackT = 0; airJump = 1; flip = 0; frame = 6; dropT = 0; ladder: Ladder | null = null; charge = 0; flash = 0; firing = 0; gunAlt = 0;
  swing: { hook: Hook; ang: number; av: number; len: number } | null = null; lasso: { t: number; tx: number; ty: number; foe: Foe | null; hit: boolean } | null = null;
  weapon: Weapon = ''; ammo = 0; combo = 0; comboT = 0; downT = 0; reviveT = 0;
  fanShots = 0; fanT = 0; slideCd = 0; kills = 0; pad: Pad = blankPad(); devId = ''; idx: number; respawnT = 0; deadEye: Foe[] = []; deadEyeT = 0; shake = 0; lassoCd = 0; dashCd = 0; rollT = 0; legs = -1; rollQ = false; trail: { x: number; y: number; f: number; face: number }[] = [];
  constructor(id: 'deuce' | 'mars', x: number, idx: number) { this.def = HEROES[id]; this.at = ART.atlas[id]; this.x = x; this.y = GROUND; this.idx = idx; }
  get id() { return this.def.id; }
  // invincibility frames: after a hit, and all through a dash or forward roll
  get iframe() { return this.inv > 0 || this.state === 'dash' || this.state === 'roll' || this.state === 'slide' || this.state === 'downed'; }
  box() { const h = this.state === 'slide' || this.state === 'roll' ? 40 : (this.pad.y > 0.5 && this.onGround && this.state === 'normal') || (this.kneelL && this.state === 'normal') ? 66 : 96; return { x0: this.x - 18, x1: this.x + 18, y0: this.y - h, y1: this.y }; }
}

// ---------------------------------------------------------------- foes
const FOE: Record<string, { hp: number; score: number; walk: number[]; aim: number; alt: number; hit: number; dead: number; speed: number; w: number; h: number }> = {
  rifle: { hp: 2, score: 100, walk: [0, 1], aim: 2, alt: 3, hit: 4, dead: 5, speed: 95, w: 34, h: 100 },
  bomb: { hp: 2, score: 150, walk: [6, 7], aim: 8, alt: 9, hit: 10, dead: 11, speed: 85, w: 34, h: 100 },
  knife: { hp: 1, score: 150, walk: [12, 13], aim: 14, alt: 15, hit: 16, dead: 17, speed: 260, w: 30, h: 90 },
  brute: { hp: 10, score: 400, walk: [18, 19], aim: 20, alt: 21, hit: 22, dead: 23, speed: 60, w: 50, h: 118 },
  rider: { hp: 5, score: 300, walk: [0, 1, 2], aim: 3, alt: 3, hit: 4, dead: 5, speed: 300, w: 80, h: 160 },
  shield: { hp: 4, score: 300, walk: [0, 1], aim: 2, alt: 2, hit: 3, dead: 3, speed: 70, w: 48, h: 118 },
  lasso: { hp: 2, score: 250, walk: [4, 5], aim: 6, alt: 6, hit: 7, dead: 7, speed: 150, w: 32, h: 110 },
  gatling: { hp: 22, score: 800, walk: [8], aim: 9, alt: 8, hit: 8, dead: 10, speed: 0, w: 120, h: 100 },
  sniper: { hp: 2, score: 300, walk: [11], aim: 11, alt: 11, hit: 11, dead: 11, speed: 0, w: 120, h: 44 },
  boss: { hp: 110, score: 5000, walk: [1, 2], aim: 4, alt: 3, hit: 8, dead: 10, speed: 150, w: 44, h: 118 },
  // stage 2: the Ashford Sisters (frames are in boss2.ts), stage 3: Senora Calavera
  ruby: { hp: 100, score: 4000, walk: [1, 2], aim: 4, alt: 3, hit: 6, dead: 7, speed: 170, w: 40, h: 112 },
  garnet: { hp: 100, score: 4000, walk: [1, 2], aim: 4, alt: 3, hit: 6, dead: 7, speed: 170, w: 40, h: 112 },
  calavera: { hp: 170, score: 10000, walk: [1, 2], aim: 3, alt: 4, hit: 8, dead: 9, speed: 210, w: 38, h: 116 },
  ezekiel: { hp: 210, score: 15000, walk: [1, 2], aim: 3, alt: 4, hit: 7, dead: 8, speed: 120, w: 44, h: 124 },
  // the Golden Spur's bartender, behind his counter (saloon.ts draws him)
  barkeep: { hp: 9, score: 1000, walk: [0], aim: 99, alt: 99, hit: 99, dead: 99, speed: 0, w: 50, h: 60 },
  thorne: { hp: 300, score: 50000, walk: [1, 2], aim: 3, alt: 4, hit: 8, dead: 9, speed: 90, w: 56, h: 128 },
};
export class Foe {
  kind: string; x: number; y: number; vx = 0; vy = 0; face = -1; hp: number; state = 'enter'; st = 0; cd: number; anim = 0;
  onGround = true; plat: Plat | null = null; fixed = false; standX = 0; flash = 0; fade = 1; stun = 0; popY = 0; kneel = false; marked = false; phase = 0; target: Hero | null = null; scale = 1;
  constructor(kind: string, x: number, y: number) { this.kind = kind; this.x = x; this.y = y; this.hp = FOE[kind].hp; this.cd = rnd(0.8, 1.6); }
  get d() { return FOE[this.kind]; }
  box() { const d = this.d, k = this.scale; const h = (this.kneel ? d.h * 0.72 : d.h) * k; return { x0: this.x - d.w * k / 2, x1: this.x + d.w * k / 2, y0: this.y - h + this.popY, y1: this.y }; }
  get dead() { return this.state === 'dying' || this.state === 'dead'; }
}

// Gideon (kind 'boss') and the later stages' bosses
export const isBoss = (f: Foe) => f.kind === 'boss' || BOSS2_KINDS.has(f.kind);

// ---------------------------------------------------------------- the game
export class Game {
  heroes: Hero[] = []; foes: Foe[] = []; bullets: Bullet[] = []; parts: Part[] = []; pickups: Pickup[] = [];
  plats: Plat[] = []; covers: Cover[] = []; ladders: Ladder[] = []; hooks: Hook[] = []; blds: Bld[] = [];
  camX = 0; camLock = -1; waveI = 0; pending: { s: Spawn; t: number; wave: number }[] = []; lockWave = -1;
  closeCalls = 0;
  time = 0; shake = 0; slowmo = 0; freeze = 0; flashT = 0; banner: { text: string; sub: string; t: number } | null = null;
  boss: Foe | null = null; bossIntro = 0; cleared = false; clearT = 0; over = false; overT = 0; god = false;
  msgs: { text: string; t: number; x: number; y: number; col: string }[] = [];
  life: Life; sal: Saloon; bf: BossFight | null = null; b2: Boss2 | null = null; xMax = LEVEL_END - 20; rdt = 0; x: Extras; stage = 1;
  constructor(ids: ('deuce' | 'mars')[], diff = 1, stage = 1) {
    setStage(stage); this.stage = STAGE.n; this.xMax = LEVEL_END - 20;
    this.x = new Extras(this, diff);
    this.buildLevel();
    this.life = new Life(this);
    this.sal = new Saloon(this);
    ids.forEach((id, i) => { const h = new Hero(id, 120 + i * 70, i); h.maxHp = h.hp = this.x.D.hp; this.heroes.push(h); });
    this.banner = { text: STAGE.name, sub: STAGE.sub, t: 3.2 };
  }
  addHero(id: 'deuce' | 'mars') { const h = new Hero(id, this.camX + 80, this.heroes.length); h.maxHp = h.hp = this.x.D.hp; h.y = 0; h.vy = 0; h.onGround = false; h.inv = 2.5; this.heroes.push(h); return h; }

  buildLevel() {
    const town = ART.atlas[STAGE.atlas];
    for (const [key, x] of STREET) {
      const b = BUILD[key];
      let w = 360, h = 300, s = 1;
      const at = b.atlas ? ART.atlas[b.atlas] : town;
      if (at) { const f = at.frames[b.frame]; s = b.scale; w = f[2] * s; h = f[3] * s; }
      const y = GROUND - h;
      const bl: Bld = { key, x, y, w, h, s, frame: b.frame, at: b.atlas, doors: (b.doors || []).map((d) => x + d * w), windows: (b.windows || []).map(([wx, wy]) => ({ x: x + wx * w, y: y + wy * h })), roofY: y + (b.plats.length ? Math.min(...b.plats.map((p) => p[2])) : 0.15) * h };
      this.blds.push(bl);
      for (const p of b.plats) this.plats.push({ x0: x + p[0] * w, x1: x + p[1] * w, y: y + p[2] * h });
      for (const l of b.ladders || []) this.ladders.push({ x: x + l[0] * w, y0: y + l[1] * h, y1: GROUND, drawn: !!l[2] });
      for (const k of b.hooks || []) this.hooks.push({ x: x + k[0] * w, y: y + k[1] * h });
    }
    // barrels and crates: cover from enemy fire (and something to stand on) until they're shot to pieces
    const pr = ART.atlas.rider;
    for (const [cx, kind] of COVER) {
      const frame = kind === 'barrel' ? 6 : 7; const s = 0.7; const f = pr?.frames[frame];
      const w = (f ? f[2] : 70) * s * 0.86, h = (f ? f[3] : 70) * s * 0.94;
      const plat: Plat = { x0: cx - w / 2, x1: cx + w / 2, y: GROUND - h };
      this.plats.push(plat);
      this.covers.push({ x: cx, w, h, hp: kind === 'barrel' ? 4 : 3, max: kind === 'barrel' ? 4 : 3, frame, s, plat, hitT: 0 });
    }
    // lasso hooks on poles and signs along the street
    for (const hx of STAGE.hooks) this.hooks.push({ x: hx, y: GROUND - 260 });
  }
  platAt(x: number, y0: number, y1: number, ignore: boolean): Plat | null {
    if (y1 >= GROUND && y0 <= GROUND + 1) return null; // ground handled separately
    if (ignore) return null;
    for (const p of this.plats) if (x >= p.x0 && x <= p.x1 && y0 <= p.y + 1 && y1 >= p.y) return p;
    return null;
  }

  // ------------------------------------------------------------ update
  update(dt: number) {
    // arcade hit-stop: the whole picture holds for a few frames on a solid hit
    if (this.freeze > 0) { this.freeze -= dt; this.shake = Math.max(0, this.shake - dt * 10); return; }
    this.time += dt; this.rdt = dt;
    if (this.slowmo > 0) { this.slowmo -= dt; dt *= 0.35; }
    if (this.bf) this.bf.input();
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }
    this.shake = Math.max(0, this.shake - dt * 30); this.flashT = Math.max(0, this.flashT - dt); for (const c of this.covers) c.hitT = Math.max(0, c.hitT - dt);
    for (const h of this.heroes) this.updHero(h, dt);
    this.sal.update(dt);
    if (!this.sal.active) this.updCamera(dt);
    if (!this.sal.active && !this.sal.trans) this.updWaves(dt);
    for (const f of this.foes) if (!(this.bf && this.bf.lock && f.kind !== 'boss' && !f.dead)) this.updFoe(f, dt);
    if (this.bf) this.bf.update(dt, this.rdt);
    if (this.b2) this.b2.update(dt);
    if (!this.sal.active) this.life.update(dt);
    this.foes = this.foes.filter((f) => f.state !== 'gone');
    this.updBullets(dt);
    this.updParts(dt);
    this.updPickups(dt);
    this.x.update(dt);
    for (const m of this.msgs) { m.t -= dt; m.y -= dt * 40; }
    this.msgs = this.msgs.filter((m) => m.t > 0);
    if (this.boss && (this.bf ? this.bf.done : this.b2 ? this.b2.done : this.boss.state === 'dead') && !this.cleared) { this.cleared = true; this.clearT = 0; sfx.fanfare(); }
    if (this.cleared) this.clearT += dt;
    const living = this.heroes.filter((h) => !h.out);
    if (!living.length && this.heroes.length) { this.over = true; this.overT += dt; }
  }

  updCamera(dt: number) {
    const act = this.heroes.filter((h) => !h.out && h.alive);
    if (!act.length) return;
    const lead = Math.max(...act.map((h) => h.x)), tail = Math.min(...act.map((h) => h.x));
    let want = lead - VW * 0.42;
    want = Math.min(want, tail - 60);
    const C = this.bf?.chase;
    const limit = this.bf?.ride ? this.camX : C ? (C.lock ? C.gx : C.x1 - VW + (this.bf?.run ? 300 : 50)) : this.lockWave >= 0 ? this.camX : Math.min(BOSS_X, this.sal.camLimit());
    want = clamp(want, this.camX, Math.max(this.camX, limit));
    this.camX += (want - this.camX) * Math.min(1, dt * 6);
    // a gunman left on a roof just behind the arena would hold the boss back off screen: he slips away
    if (!this.boss && this.camX >= BOSS_X - 4 && this.waveI >= WAVES.length) for (const f of this.foes) if (!f.dead && f.fixed && f.x < this.camX - 10) f.state = 'gone';
    if (!this.boss && this.camX >= BOSS_X - 4 && this.waveI >= WAVES.length && this.lockWave < 0 && !this.foes.some((f) => !f.dead)) this.startBoss();
  }

  updWaves(dt: number) {
    while (this.waveI < WAVES.length && this.camX >= WAVES[this.waveI][0] && this.lockWave < 0) {
      const [, list, lock] = WAVES[this.waveI];
      for (const s of list) this.pending.push({ s, t: s[3], wave: this.waveI });
      if (lock) this.lockWave = this.waveI;
      this.waveI++;
    }
    for (const p of this.pending) { p.t -= dt; if (p.t <= 0) this.spawn(p.s, p.wave); }
    this.pending = this.pending.filter((p) => p.t > 0);
    if (this.lockWave >= 0 && !this.pending.some((p) => p.wave === this.lockWave) && !this.foes.some((f) => !f.dead && (f as any).wave === this.lockWave)) {
      this.lockWave = -1; this.msg('GO! >>', this.camX + VW - 120, 200, '#ffd36b', 1.6);
    }
  }

  spawn(s: Spawn, wave: number): void {
    let [kind, where, xx] = s; let bounty = '';
    if (kind.startsWith('bounty:')) { bounty = kind.slice(7); kind = BOUNTIES[bounty].kind; }
    let x = this.camX + VW + 40, y = GROUND, face = -1;
    if (kind === 'rider' && !ART.atlas.rider) { this.spawn(['knife', where, xx, 0], wave); return; }
    if (where === 'L') { x = this.camX - 40; face = 1; }
    const f = new Foe(kind, x, y); f.face = face; (f as any).wave = wave;
    if (where === 'door') { f.x = this.nearestDoor(xx); f.fade = 0; f.state = 'door'; }
    if (where === 'win') {
      const bx = Math.floor(xx), frac = xx - bx; const b = this.blds.find((b) => Math.abs(b.x - bx) < 2);
      const w = b ? b.windows.reduce((a, c) => (Math.abs((c.x - b.x) / b.w - frac) < Math.abs((a.x - b.x) / b.w - frac) ? c : a), b.windows[0]) : null;
      if (w) { f.x = w.x; f.y = w.y + 52; f.fixed = true; f.state = 'window'; f.popY = 60; f.onGround = true; (f as any).clipY = w.y + 34; } else { f.x = this.camX + VW + 40; }
    }
    if (where === 'roof') {
      const b = this.blds.find((b) => Math.abs(b.x - xx) < 2) || this.blds.find((b) => xx >= b.x && xx <= b.x + b.w);
      const tops = b ? this.plats.filter((q) => q.x0 >= b.x - 2 && q.x1 <= b.x + b.w + 2 && Math.abs(q.y - b.roofY) < 2) : [];
      const top = tops[Math.floor(Math.random() * tops.length)];
      if (b) { f.x = top ? rnd(top.x0 + (top.x1 - top.x0) * 0.25, top.x1 - (top.x1 - top.x0) * 0.25) : b.x + b.w * rnd(0.35, 0.75); f.y = b.roofY; f.plat = this.platAt(f.x, b.roofY - 2, b.roofY + 2, false); f.state = 'drop'; f.fade = 0; f.fixed = kind !== 'knife'; }
    }
    if (kind === 'rider') { f.y = GROUND; f.state = 'ride'; f.vx = face * FOE.rider.speed; }
    if (kind === 'gatling') { f.x = this.camX + VW - 110; f.fixed = true; f.fade = 0; f.state = 'drop'; f.cd = 1.4; }
    if (kind === 'sniper' || kind === 'shield' || kind === 'lasso') f.cd = rnd(1.4, 2.2);
    f.standX = rnd(260, 420);
    if (bounty) this.x.makeBounty(f, bounty);
    f.target = this.nearestHero(f.x);
    this.foes.push(f);
  }
  nearestDoor(x: number) { let best = x, d = 1e9; for (const b of this.blds) for (const dx of b.doors) if (Math.abs(dx - x) < d) { d = Math.abs(dx - x); best = dx; } return best; }
  nearestHero(x: number, y = GROUND): Hero | null {
    let best: Hero | null = null, d = 1e9;
    for (const h of this.heroes) if (h.alive && !h.out && h.state !== 'downed') { const dd = Math.abs(h.x - x) + Math.abs(h.y - y) * 0.5; if (dd < d) { d = dd; best = h; } }
    return best;
  }

  // ------------------------------------------------------------ hero logic
  updHero(h: Hero, dt: number) {
    const p = h.pad, d = h.def, F = d.frames;
    h.inv = Math.max(0, h.inv - dt); h.fireCd -= dt; h.flash = Math.max(0, h.flash - dt); h.dropT -= dt; h.slideCd -= dt; h.lassoCd -= dt; h.dashCd -= dt; h.rollT -= dt; if (h.state !== 'dash' && h.state !== 'roll' && h.trail.length) h.trail.shift();
    h.anim += dt; h.st += dt; h.firing = Math.max(0, h.firing - dt); h.recoil = Math.max(0, h.recoil - dt * 6);
    if (h.rackT > 0) { h.rackT -= dt; if (h.rackT <= 0) { this.shell(h.x + h.face * 6, h.y - 66, -h.face); this.shell(h.x + h.face * 4, h.y - 68, -h.face); sfx.rack(); } }
    if (h.out) return;
    if (!h.alive) {
      h.respawnT -= dt;
      // knocked flat: fall all the way down onto the roof (or the street) before lying still, never left hanging in the air
      if (!h.onGround) {
        if (this.bf?.chase) { let best = null as Plat | null, bd = 1e9; for (const pl of this.plats) { const dd = h.x < pl.x0 ? pl.x0 - h.x : h.x > pl.x1 ? h.x - pl.x1 : 0; if (dd < bd) { bd = dd; best = pl; } } if (best && h.y <= best.y + 2) h.x += (clamp(h.x, best.x0 + 24, best.x1 - 24) - h.x) * Math.min(1, dt * 10); }
        h.dropT = 0; this.physics(h, dt); h.vx *= 0.985;
      }
      h.frame = h.onGround && h.st > 0.3 ? F.down : F.knock;
      if (h.respawnT <= 0) {
        if (h.lives > 0 || this.god) { h.alive = true; h.hp = h.maxHp; h.inv = 3; h.state = 'normal'; h.y = 40; h.vy = 0; h.onGround = false; h.x = clamp(h.x, this.camX + 80, this.camX + VW - 80); h.pips = Math.max(h.pips, 2); }
        else h.out = true;
      }
      return;
    }
    if (this.sal.heroCtl(h, dt)) return;
    if (h.state === 'downed') { h.frame = F.down; h.vx = 0; this.physics(h, dt); return; }
    // --- specials
    if (p.specialP && h.pips >= 1 && h.state !== 'special' && h.state !== 'hurt') this.doSpecial(h);
    if (h.state === 'special') return this.updSpecial(h, dt);
    // --- hurt
    if (h.state === 'hurt') {
      h.vy += G * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.frame = F.knock;
      this.landCheck(h);
      if (h.st > 0.45 && h.onGround) { h.state = 'normal'; }
      h.x = clamp(h.x, this.camX + 20, this.camX + VW - 20);
      return;
    }
    // --- ladder
    if (h.state === 'climb' && h.ladder) {
      const L = h.ladder; h.x = L.x; h.vy = 0;
      h.y += p.y * 170 * dt;
      if (Math.abs(p.y) > 0.3) h.anim += dt * 2;
      h.frame = F.climb[Math.floor(h.anim * 5) % 2];
      if (h.y <= L.y0) {
        // climb over the top onto the balcony or walkway (the ladder can sit just past the platform's edge)
        h.y = L.y0; const pl = this.plats.find((p) => Math.abs(p.y - L.y0) < 6 && L.x >= p.x0 - 30 && L.x <= p.x1 + 30);
        if (pl) { const tx = clamp(L.x, pl.x0 + 22, pl.x1 - 22); h.state = 'mount'; h.st = 0; h.ladder = null; h.plat = pl; (h as any).mountFrom = h.x; (h as any).mountTo = tx; if (Math.abs(tx - h.x) > 2) h.face = tx > h.x ? 1 : -1; }
        else { h.state = 'normal'; h.onGround = false; h.ladder = null; }
      }
      if (h.y >= L.y1) { h.y = L.y1; h.state = 'normal'; h.onGround = true; h.plat = null; }
      if (p.jumpP) { h.state = 'normal'; h.vy = -d.jump * 0.75; h.vx = p.x * d.speed; h.onGround = false; h.ladder = null; }
      if (p.fireP || p.fire) { h.state = 'normal'; h.onGround = false; h.vy = 0; }
      return;
    }
    // --- stepping off the top of a ladder
    if (h.state === 'mount') {
      const A = h as any; const k = Math.min(1, h.st / 0.16);
      h.x = A.mountFrom + (A.mountTo - A.mountFrom) * k; h.y = h.plat ? h.plat.y : h.y; h.vx = 0; h.vy = 0; h.frame = k < 0.6 ? F.getup : F.idle;
      if (k >= 1) { h.state = 'normal'; h.onGround = true; }
      return;
    }
    // --- lasso swing (Mars)
    if (h.state === 'swing' && h.swing) {
      const s = h.swing;
      const acc = -(G / s.len) * Math.sin(s.ang) + p.x * 5.5;
      s.av += acc * dt; s.av *= 0.995; s.ang += s.av * dt; s.ang = clamp(s.ang, -1.45, 1.45);
      h.x = s.hook.x + Math.sin(s.ang) * s.len; h.y = s.hook.y + Math.cos(s.ang) * s.len + 60;
      if (Math.abs(p.x) > 0.2) h.face = p.x > 0 ? 1 : -1;
      h.frame = F.swing!;
      if (p.fire && h.fireCd <= 0) this.heroFire(h, h.face, 0);
      const release = p.jumpP || p.moveP;
      if (release || h.y >= GROUND - 2) {
        const tv = s.av * s.len;
        h.vx = Math.cos(s.ang) * tv; h.vy = -Math.sin(s.ang) * tv * 0 + Math.min(-Math.abs(tv) * 0.35, 0) - (release ? 420 : 0);
        h.state = 'normal'; h.onGround = false; h.swing = null; h.lassoCd = 0.3;
        if (h.y > GROUND) h.y = GROUND;
      }
      h.x = clamp(h.x, this.camX + 20, this.camX + VW - 20);
      return;
    }
    // --- lasso throw
    if (h.lasso) {
      const L = h.lasso; L.t += dt; h.frame = F.lasso!; h.vx *= 0.8;
      if (L.foe && L.t > 0.18 && !L.hit) { L.hit = true; this.lassoYank(h, L.foe); }
      if (L.t > 0.42) h.lasso = null;
      this.physics(h, dt);
      return;
    }
    // --- dash, then a forward roll if dash is pressed again
    if (h.state === 'dash') {
      if (p.moveP) h.rollQ = true;
      const k = h.st / 0.2; h.vx = h.face * (680 - 360 * k); if (!h.onGround) h.vy = Math.min(h.vy, 60);
      h.frame = F.run[2]; this.trailPush(h);
      if (h.onGround && Math.random() < 0.7) this.dust(h.x - h.face * 16, h.y);
      this.physics(h, dt);
      if (h.st > 0.2) { if (h.rollQ) this.startRoll(h); else { h.state = 'normal'; h.dashCd = 0.12; h.rollT = 0.22; } }
      return;
    }
    if (h.state === 'roll') {
      h.vx = h.face * (470 - 200 * (h.st / 0.44)); h.frame = F.crouch; this.trailPush(h);
      if (h.onGround && Math.random() < 0.5) this.dust(h.x - h.face * 10, h.y);
      this.physics(h, dt);
      if (h.st > 0.44) { h.state = 'normal'; h.dashCd = 0.3; }
      return;
    }
    // --- slide (Deuce)
    if (h.state === 'slide') {
      h.vx = h.face * Math.max(120, 560 - h.st * 900); h.frame = F.slide;
      if (Math.random() < 0.6) this.dust(h.x - h.face * 20, h.y);
      for (const f of this.foes) if (!f.dead && f.kind !== 'rider' && !f.fixed && Math.abs(f.x - h.x) < 40 && Math.abs(f.y - h.y) < 20 && !(f as any).slid) { (f as any).slid = true; this.hitFoe(f, 2, h, h.face * 260); }
      this.physics(h, dt);
      if (p.moveP && h.st > 0.04) h.rollQ = true;
      this.trailPush(h);
      if (h.st > 0.42) { for (const f of this.foes) (f as any).slid = false; if (h.rollQ && h.onGround) { this.startRoll(h); return; } h.state = 'normal'; h.slideCd = 0.15; h.rollT = 0.2; }
      return;
    }
    // --- normal movement
    const crouch = p.y > 0.5 && h.onGround;
    // Down always crouches, up on a roof too (no standing shoot-down; jump and hold Down to fire downwards)
    const ledge = false as boolean;
    // pressing Down on a raised platform before shooting drops you to one knee (already shooting: you stay standing)
    if (!ledge) h.kneelL = false;
    else if (p.downP && !p.fire && h.firing <= 0 && F.kneel45 !== undefined) { h.kneelL = true; h.kneelT = 0.1; }
    h.kneelT = Math.max(0, h.kneelT - dt);
    const up = p.y < -0.5;
    // ladders
    if (Math.abs(p.y) > 0.5 && h.onGround) {
      for (const L of this.ladders) {
        if (Math.abs(h.x - L.x) < (p.y > 0.5 ? 34 : 22) && ((up && h.y > L.y0 + 4 && h.y <= L.y1 + 2) || (p.y > 0.5 && Math.abs(h.y - L.y0) < 4))) {
          h.state = 'climb'; h.ladder = L; h.x = L.x; h.onGround = false; if (p.y > 0.5) h.y += 6; return;
        }
      }
    }
    let speed = d.speed;
    if (h.firing > 0 && h.onGround && h.id === 'mars') speed *= 0.7;
    h.vx = h.kneelL ? 0 : ledge ? (Math.abs(p.x) > 0.3 ? p.x * speed * 0.55 : 0) : crouch ? 0 : p.x * speed;
    if (Math.abs(p.x) > 0.2 && !(h.firing > 0 && p.fire && h.id === 'deuce' && false)) h.face = p.x > 0 ? 1 : -1;
    // jump / drop / slide
    if (p.jumpP && h.onGround) {
      if (crouch && h.plat) { h.dropT = 0.28; h.onGround = false; h.plat = null; h.y += 2; }
      else if (crouch && h.id === 'deuce' && h.slideCd <= 0) { this.startSlide(h); return; }
      else { h.vy = -d.jump; h.onGround = false; h.plat = null; sfx.jump(); }
    } else if (p.jumpP && !h.onGround && h.airJump > 0) {
      // double jump: a second kick off thin air with a little somersault and a dust ring
      h.airJump = 0; h.vy = -d.jump * 0.86; h.flip = 0.24; sfx.jump(); sfx.dash();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; this.parts.push({ x: h.x + Math.cos(a) * 10, y: h.y - 4, vx: Math.cos(a) * 140, vy: Math.sin(a) * 40, life: 0.35, max: 0.35, kind: 'smoke', s: 6, col: '#e8d0b0' }); }
    }
    if (h.onGround) h.airJump = this.bf?.ride ? 0 : 1; // no double jump in the saddle
    h.flip = Math.max(0, h.flip - dt);
    if (p.jump === false && h.vy < -250) h.vy += G * dt * 1.4; // short hop
    if (p.moveP && h.rollT > 0 && !(h.id === 'mars' && up)) { this.startRoll(h); return; }
    if (p.moveP) {
      if (h.id === 'mars' && up && h.lassoCd <= 0) { if (this.tryLasso(h)) return; }
      else if (h.id === 'deuce' && h.onGround && h.slideCd <= 0 && h.dashCd <= 0) { this.startSlide(h); return; }
      else if (h.id === 'mars' && h.dashCd <= 0) { this.startDash(h); return; }
    }
    // aim
    let ax = h.face, ay = 0;
    if (up) { ay = -1; ax = Math.abs(p.x) > 0.3 ? h.face : 0; }
    else if (h.kneelL) { ay = 1; ax = Math.abs(p.x) > 0.3 ? h.face : h.face * 0.36; }
    else if (crouch && Math.abs(p.x) > 0.3) { ay = 1; ax = h.face; } // crouched + Down-forward: shoot diagonally down
    else if (p.y > 0.5 && (!h.onGround || ledge)) { ay = 1; ax = Math.abs(p.x) > 0.3 ? h.face : !h.onGround ? h.face * 0.12 : 0; }
    h.aimX = ax; h.aimY = ay;
    // fire (a press right next to an outlaw is a pistol-whip; a weapon pickup fires while held)
    if (p.fireP && h.fireCd <= 0 && ay === 0 && this.x.melee(h)) { /* whap */ }
    else if (h.weapon) {
      if (p.fire && h.fireCd <= 0) this.heroFire(h, ax, ay);
    } else if (h.id === 'deuce') {
      if (p.fire && h.fireCd <= 0) this.heroFire(h, ax, ay);
    } else {
      if (p.fireP && h.fireCd <= 0) { this.heroFire(h, ax, ay); h.charge = 0; }
      else if (p.fire) { h.charge += dt; if (h.charge > 0.25) h.vx *= 0.5; }
      else { if (h.charge > 0.95) this.marsLongShot(h, ax, ay); h.charge = 0; }
    }
    this.physics(h, dt);
    // pick frame (legs >= 0: draw that run frame's legs under the aiming top half)
    h.legs = -1;
    if (!h.onGround) {
      if (h.firing > 0 || p.fire) h.frame = ay > 0 ? (Math.abs(ax) > 0.5 && F.aimDD !== undefined ? F.aimDD : F.aimDown) : ay < 0 ? (ax ? F.aimD : F.aimU) : F.run[1];
      else h.frame = ay > 0 ? F.aimDown : h.vy < 0 ? F.rise : F.fall;
    } else if (h.kneelL) h.frame = h.kneelT > 0 ? F.kneel20! : Math.abs(ax) > 0.5 ? F.kneel45! : F.kneel70!;
    else if (ledge) h.frame = ax ? (Math.abs(h.vx) > 10 ? F.walkDD![Math.floor(h.anim * 7) % 4] : F.aimDD!) : F.aimSD!;
    else if (crouch) h.frame = ay > 0 && F.kneel45 !== undefined ? F.kneel45 : F.crouch;
    else if (Math.abs(h.vx) > 10) { const run = F.run[Math.floor(h.anim * (h.id === 'deuce' ? 12 : 11)) % 6]; if (ay < 0) { h.frame = ax ? F.aimD : F.aimU; h.legs = run; } else h.frame = run; }
    else if (ay < 0) h.frame = ax ? F.aimD : F.aimU;
    else if (h.firing > 0 || p.fire) h.frame = h.charge > 0.25 ? F.crouch : F.aimF;
    else h.frame = h.id === 'mars' && h.firing > -0.3 && h.fireCd > 0.05 ? F.lever! : F.idle;
  }
  physics(h: Hero, dt: number) {
    h.vy += G * dt; h.x += h.vx * dt;
    const oy = h.y; h.y += h.vy * dt;
    h.x = clamp(h.x, this.camX + 20, Math.min(this.camX + VW - 20, this.xMax));
    if (h.onGround && h.plat && (h.x < h.plat.x0 || h.x > h.plat.x1)) { h.onGround = false; h.plat = null; }
    if (h.onGround && !h.plat) { h.y = GROUND; h.vy = 0; return; }
    if (h.onGround && h.plat) { h.y = h.plat.y; h.vy = 0; return; }
    if (h.vy >= 0) {
      if (h.dropT <= 0) for (const pl of this.plats) if (h.x >= pl.x0 && h.x <= pl.x1 && oy <= pl.y + 1 && h.y >= pl.y) { h.y = pl.y; h.vy = 0; h.onGround = true; h.plat = pl; sfx.land(); this.dust(h.x, h.y); return; }
      if (h.y >= GROUND) { h.y = GROUND; h.vy = 0; h.onGround = true; h.plat = null; sfx.land(); this.dust(h.x, h.y); }
    }
  }
  landCheck(h: Hero) {
    if (h.vy >= 0 && h.y >= GROUND) { h.y = GROUND; h.vy = 0; h.onGround = true; h.plat = null; }
    for (const pl of this.plats) if (h.vy >= 0 && h.x >= pl.x0 && h.x <= pl.x1 && Math.abs(h.y - pl.y) < 10) { h.y = pl.y; h.vy = 0; h.onGround = true; h.plat = pl; }
  }
  muzzle(h: Hero, ax: number, ay: number) {
    if (this.bf?.ride) {
      // offsets measured on the painted horse frames (gun tip / rifle muzzle), scaled to the size the riders are drawn
      const o = h.face < 0 ? (ay < 0 ? { x: -(ax ? 92 : 30), y: -168 } : ART.atlas.horsebackrun ? (h.id === 'mars' ? { x: -110, y: -151 } : { x: -93, y: -149 }) : h.id === 'mars' ? { x: -128, y: -127 } : { x: -100, y: -101 }) : ay < 0 ? { x: !ax ? 40 : 72, y: -172 } : ART.atlas.horsefire ? (h.id === 'mars' ? { x: 56, y: -151 } : { x: 62, y: -154 }) : { x: 72, y: -154 };
      return { x: h.x + o.x * RIDE_K, y: h.y + 4 + o.y * RIDE_K };
    }
    const F = h.def.frames; let fr = h.frame;
    if (ay < 0) fr = ax ? F.aimD : F.aimU; else if (ay > 0) fr = (h.frame === F.aimSD || h.frame === F.aimDD || h.frame === F.kneel20 || h.frame === F.kneel45 || h.frame === F.kneel70 || (F.walkDD || []).includes(h.frame)) ? h.frame : Math.abs(ax) > 0.5 && F.aimDD !== undefined ? F.aimDD : F.aimDown;
    else if (h.onGround && h.pad.y > 0.5) fr = F.crouch;
    else if (!h.onGround) fr = F.run[1];
    else if (Math.abs(h.vx) < 10) fr = F.aimF;
    const m = h.at.muzzle[String(fr)] || h.at.muzzle[String(F.aimF)] || [40, -80];
    return { x: h.x + m[0] * h.face, y: h.y + m[1] };
  }
  heroFire(h: Hero, ax: number, ay: number) {
    const d = h.def; h.firing = 0.25;
    let m = this.muzzle(h, ax, ay);
    if (h.state === 'swing') m = { x: h.x + h.face * 50, y: h.y - 60 };
    const len = Math.hypot(ax, ay) || 1; let vx = ax / len, vy = ay / len;
    if (h.state !== 'swing' && h.state !== 'special' && this.x.fire(h, m, vx, vy)) return;
    this.x.stats.shots++;
    if (h.id === 'mars') { this.marsBlast(h, m, vx, vy); return; }
    h.gunAlt ^= 1; m.y += h.gunAlt ? -5 : 4; { const sp = rnd(-0.04, 0.04); const c = Math.cos(sp), s = Math.sin(sp); [vx, vy] = [vx * c - vy * s, vx * s + vy * c]; } sfx.pistol();
    this.bullets.push({ x: m.x, y: m.y, vx: vx * d.bulletSpeed, vy: vy * d.bulletSpeed, life: d.bulletLife * (h.longR ? 1.35 : 1), dmg: d.dmg, pierce: d.pierce, foe: false, kind: h.id, hit: new Set(), owner: h, r: 6, t: 0 });
    h.fireCd = d.fireGap;
    this.flashAt(m.x, m.y, vx, vy, 1);
    this.shell(h.x, h.y - 70, -h.face);
  }
  // Mars's lever-action shotgun: three pellets in a fan, brutal up close, weak at range
  marsBlast(h: Hero, m: { x: number; y: number }, vx: number, vy: number) {
    const d = h.def;
    for (const a of [-0.17, 0, 0.17]) {
      const aa = a + rnd(-0.03, 0.03); const c = Math.cos(aa), s = Math.sin(aa); const sp = d.bulletSpeed * rnd(0.94, 1.06);
      this.bullets.push({ x: m.x, y: m.y, vx: (vx * c - vy * s) * sp, vy: (vx * s + vy * c) * sp, life: h.longR ? d.bulletLife : d.bulletLife * 0.56, dmg: 1, pierce: false, foe: false, kind: 'pellet3', hit: new Set(), owner: h, r: 7, t: 0 });
    }
    for (let i = 0; i < 6; i++) { const a = Math.atan2(vy, vx) + rnd(-0.45, 0.45), sp = rnd(250, 520); this.parts.push({ x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(0.12, 0.22), max: 0.22, kind: 'spark', s: 2 }); }
    for (let i = 0; i < 3; i++) this.parts.push({ x: m.x + vx * 14, y: m.y + vy * 14, vx: vx * rnd(40, 110) + rnd(-20, 20), vy: vy * rnd(40, 110) - rnd(10, 40), life: rnd(0.5, 0.8), max: 0.8, kind: 'smoke', s: rnd(8, 13) });
    this.flashAt(m.x, m.y, vx, vy, 1.9);
    h.fireCd = d.fireGap; h.firing = 0.4; h.recoil = 1; h.rackT = 0.2;
    if (h.onGround && Math.abs(vy) < 0.5) h.x -= h.face * 4; // the kick shoves her back a touch
    this.shake = Math.max(this.shake, 5); sfx.shotgun();
  }
  marsLongShot(h: Hero, ax: number, ay: number) {
    const m = this.muzzle(h, ax, ay); const len = Math.hypot(ax, ay) || 1;
    this.bullets.push({ x: m.x, y: m.y, vx: ax / len * 2200, vy: ay / len * 2200, life: 0.8, dmg: 9, pierce: true, foe: false, kind: 'long', hit: new Set(), owner: h, r: 12, t: 0 });
    this.flashAt(m.x, m.y, ax / len, ay / len, 2.4); this.shake = 8; sfx.longshot(); h.fireCd = 0.35; h.firing = 0.4;
    this.msg('LONG SHOT!', h.x, h.y - 140, '#ffe08a', 0.9);
  }
  doSpecial(h: Hero) {
    h.pips -= 1; h.state = 'special'; h.st = 0; h.inv = Math.max(h.inv, 0.9); h.vx = 0;
    if (h.id === 'deuce') { h.fanShots = 0; h.fanT = 0; this.msg('FAN THE HAMMER!', h.x, h.y - 150, '#ff7a5a', 1.2); sfx.special(); }
    else {
      const targets = this.foes.filter((f) => !f.dead && f.x > this.camX - 10 && f.x < this.camX + VW + 10 && f.fade > 0.5 && f.state !== 'door').slice(0, 7);
      h.deadEye = targets; h.deadEyeT = 0; for (const f of targets) f.marked = true;
      this.slowmo = 0.9; this.msg('DEAD EYE', h.x, h.y - 150, '#ff4848', 1.3); sfx.special();
    }
  }
  updSpecial(h: Hero, dt: number) {
    const F = h.def.frames; h.vy += G * dt; h.y += h.vy * dt; this.landCheck(h); if (!h.onGround && h.y > GROUND) h.y = GROUND;
    if (h.id === 'deuce') {
      h.frame = F.special; h.fanT -= dt;
      if (h.fanT <= 0 && h.fanShots < 10) {
        const a = (-0.55 + (h.fanShots / 9) * 0.95) * 1; const vx = Math.cos(a) * h.face, vy = Math.sin(a);
        const m = this.muzzle(h, h.face, 0); m.x = h.x + h.face * 60; m.y = h.y - 80;
        this.bullets.push({ x: m.x, y: m.y, vx: vx * 1100, vy: vy * 1100, life: 0.6, dmg: 3, pierce: false, foe: false, kind: 'deuce', hit: new Set(), owner: h, r: 8, t: 0 });
        this.flashAt(m.x, m.y, vx, vy, 1.5); sfx.pistol(); this.shake = Math.max(this.shake, 4);
        h.fanShots++; h.fanT = 0.045;
      }
      if (h.st > 0.6) h.state = 'normal';
    } else {
      h.frame = F.crouch; h.deadEyeT += dt;
      const n = Math.floor((h.deadEyeT - 0.35) / 0.09);
      for (let i = 0; i < h.deadEye.length; i++) {
        const f = h.deadEye[i];
        if (i <= n && f.marked) {
          f.marked = false; if (f.dead) continue;
          const m = { x: h.x + h.face * 55, y: h.y - 56 };
          this.parts.push({ x: m.x, y: m.y, vx: f.x - m.x, vy: f.y - f.d.h * 0.6 + f.popY - m.y, life: 0.25, max: 0.25, kind: 'tracer', s: 1 });
          this.hitFoe(f, isBoss(f) ? 12 : 8, h, h.face * 200); sfx.rifle(); this.flashAt(m.x, m.y, Math.sign(f.x - h.x) || 1, 0, 1.6);
        }
      }
      if (h.deadEyeT > 0.5 + h.deadEye.length * 0.09) { h.state = 'normal'; h.deadEye = []; }
    }
  }
  startDash(h: Hero) {
    if (Math.abs(h.pad.x) > 0.2) h.face = h.pad.x > 0 ? 1 : -1;
    h.state = 'dash'; h.st = 0; h.rollQ = false; h.charge = 0; h.swing = null; h.lasso = null; h.trail = [];
    if (!h.onGround) h.vy = Math.min(h.vy, 0) * 0.3;
    sfx.dash();
  }
  startSlide(h: Hero) { h.state = 'slide'; h.st = 0; h.rollQ = false; h.charge = 0; h.trail = []; sfx.slide(); }
  startRoll(h: Hero) {
    if (Math.abs(h.pad.x) > 0.2) h.face = h.pad.x > 0 ? 1 : -1;
    h.state = 'roll'; h.st = 0; h.rollQ = false; h.rollT = 0; sfx.roll();
  }
  trailPush(h: Hero) { h.trail.push({ x: h.x, y: h.y, f: h.frame, face: h.face }); if (h.trail.length > 5) h.trail.shift(); }
  tryLasso(h: Hero): boolean {
    // swing from a hook above
    let best: Hook | null = null, bd = 1e9;
    for (const k of this.hooks) { const dx = k.x - h.x, dy = h.y - 100 - k.y; if (dy > -20 && dy < 330 && Math.abs(dx) < 240 && k.x > this.camX && k.x < this.camX + VW) { const dd = Math.abs(dx) + dy * 0.3; if (dd < bd) { bd = dd; best = k; } } }
    if (best) {
      const dx = h.x - best.x, dy = h.y - 60 - best.y; const len = Math.max(90, Math.hypot(dx, dy));
      h.swing = { hook: best, ang: Math.atan2(dx, dy), av: (h.vx / len) * 1.2 + (h.onGround ? h.face * -0.2 : 0), len }; h.state = 'swing'; h.onGround = false; h.plat = null; sfx.lasso();
      if (Math.abs(h.swing.av) < 0.8) h.swing.av = -Math.sign(dx || -h.face) * 1.4;
      return true;
    }
    // or catch an outlaw in front of her
    let foe: Foe | null = null; let fd = 1e9;
    for (const f of this.foes) { if (f.dead || f.state === 'door' || f.fade < 0.5) continue; const dx = (f.x - h.x) * h.face; if (dx > 0 && dx < 330 && Math.abs(f.y - h.y) < 120 && dx < fd) { fd = dx; foe = f; } }
    h.lasso = { t: 0, tx: foe ? foe.x : h.x + h.face * 300, ty: foe ? foe.y - foe.d.h * 0.55 : h.y - 80, foe, hit: false }; h.lassoCd = 0.55; sfx.lasso();
    return true;
  }
  lassoYank(h: Hero, f: Foe) {
    if (isBoss(f)) { this.hitFoe(f, 3, h, 0); f.stun = 0.5; return; }
    if (f.kind === 'brute' || f.kind === 'rider') { this.hitFoe(f, 4, h, 0); f.stun = 1; return; }
    f.fixed = false; f.state = 'yanked'; f.st = 0; f.vx = (h.x + h.face * 50 - f.x) * 2.6; f.vy = -380; f.plat = null; f.onGround = false; f.popY = 0;
    (f as any).yanker = h;
    this.msg('YEE-HAW!', h.x, h.y - 140, '#ffd36b', 0.8);
  }

  hurtHero(h: Hero, from: number) {
    if (h.iframe || !h.alive || this.god || h.state === 'special') return;
    h.hp -= 1; h.inv = 1.8; h.flash = 0.3; this.shake = 10; this.freeze = Math.max(this.freeze, 0.09); rumble(h.devId, 0.8, 200);
    h.swing = null; h.lasso = null; h.ladder = null; h.kneelL = false;
    sfx.hurt(h.id); this.x.onHurt(h);
    if (h.hp <= 0) {
      // in co-op a partner can pick you back up before you lose the life
      if (this.x.canDown(h) && !(this.bf && (this.bf.stage === 'duel' || this.bf.ride))) { this.x.down(h); return; }
      this.killHero(h, from);
    } else { h.state = 'hurt'; h.st = 0; h.vx = Math.sign(h.x - from || -h.face) * 200; h.vy = -380; h.onGround = false; h.plat = null; }
  }

  killHero(h: Hero, from: number) {
    h.alive = false; h.lives -= 1; h.st = 0; h.respawnT = 2.2; h.vx = Math.sign(h.x - from || -h.face) * 220; h.vy = -480; h.onGround = false; h.plat = null; h.swing = null; h.ladder = null; h.state = 'dead'; h.weapon = ''; h.combo = 0; h.longR = false;
    this.msg(h.def.name + ' DOWN!', h.x, h.y - 150, '#ff5a5a', 1.4);
  }
  // ------------------------------------------------------------ foe logic
  updFoe(f: Foe, dt: number) {
    f.st += dt; f.anim += dt; f.flash = Math.max(0, f.flash - dt); f.stun = Math.max(0, f.stun - dt);
    const D = f.d;
    if (f.kind === 'boss') return this.updBoss(f, dt);
    if (f.kind === 'barkeep') return this.sal.updKeep(f, dt);
    if (this.b2 && BOSS2_KINDS.has(f.kind)) return this.b2.updFoe(f, dt);
    if (f.state === 'dying') {
      f.vy += G * dt; f.x += f.vx * dt; f.y += f.vy * dt;
      if (f.plat && f.y <= f.plat.y + 2) f.x = clamp(f.x, f.plat.x0 + 8, f.plat.x1 - 8); // bodies stay on the roof they fell on
      const floor = f.plat ? f.plat.y : GROUND;
      if (f.y >= floor) { f.y = floor; f.vy = 0; f.vx *= 0.8; if (f.st > 0.35) { f.state = 'dead'; f.st = 0; } }
      return;
    }
    if (f.state === 'dead') { if (f.st > 1.25) { f.state = 'gone'; this.parts.push({ x: f.x, y: f.y - 30, vx: 0, vy: 0, life: 0.18, max: 0.18, kind: 'pop', s: 1 }); } else if (f.x < this.camX - 200) f.state = 'gone'; return; }
    if (f.x < this.camX - 260 || f.x > this.camX + VW + 300) { if (f.st > 3) { f.state = 'gone'; return; } }
    const h = (f.target = this.nearestHero(f.x, f.y)); if (!h) return;
    if (f.state === 'yanked') {
      f.vy += G * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.97;
      if (f.y >= GROUND && f.vy > 0) { f.y = GROUND; this.hitFoe(f, 3, (f as any).yanker, 0); this.dust(f.x, f.y); this.shake = 6; if (!f.dead) { f.state = 'act'; f.stun = 1.3; } }
      return;
    }
    if (this.bf && this.bf.chase && this.bf.entrance(f, dt)) return;
    if (f.stun > 0) { f.vx = 0; return; }
    if (f.state === 'door') { f.fade = Math.min(1, f.fade + dt * 2.5); if (f.st > 0.5) { f.state = 'act'; f.st = 0; } return; }
    if (f.state === 'window') { f.popY = Math.max(0, f.popY - dt * 160); if (f.popY <= 0) { f.state = 'act'; f.st = 0; } return; }
    if (f.state === 'drop') { f.fade = Math.min(1, f.fade + dt * 3); if (f.st > 0.4) { f.state = 'act'; f.st = 0; } return; }
    if (f.state === 'ride') return this.updRider(f, h, dt);
    if (f.state === 'enter') { f.state = 'act'; f.st = 0; }
    if (this.x.updFoe(f, h, dt)) return;
    const dx = h.x - f.x; f.face = dx > 0 ? 1 : -1;
    // movement (ground foes)
    const want = f.kind === 'knife' ? 150 : f.standX;
    if (!f.fixed && f.onGround) {
      if (f.kind === 'knife' && f.cd > 0.2) { f.vx = Math.sign(dx) * D.speed; if (Math.abs(dx) < 120) f.vx = -Math.sign(dx) * D.speed * 0.6; }
      else if (Math.abs(dx) > want + 30 && f.st > 0.2 && !(f as any).aiming) f.vx = Math.sign(dx) * D.speed;
      else if (Math.abs(dx) < want - 120 && f.kind !== 'brute') f.vx = -Math.sign(dx) * D.speed * 0.8;
      else f.vx = 0;
    }
    if (!f.onGround) { f.vy += G * dt; }
    f.x += f.vx * dt; f.y += f.vy * dt;
    const floor = f.plat ? f.plat.y : GROUND;
    if (f.y >= floor) { f.y = floor; f.vy = 0; f.onGround = true; }
    if (f.plat && (f.x < f.plat.x0 + 10 || f.x > f.plat.x1 - 10)) { f.x = clamp(f.x, f.plat.x0 + 10, f.plat.x1 - 10); f.vx = 0; }
    // never back off the edge of the screen (an outlaw hiding just off camera would hold up a locked wave)
    if (f.st > 1.2 && !f.fixed && f.onGround && !f.plat) { const lo = this.camX + 34, hi = this.camX + VW - 34; if (f.x < lo) f.x = Math.min(lo, f.x + 120 * dt); else if (f.x > hi && f.vx >= 0) f.x = Math.max(hi, f.x - 120 * dt); }
    // attacks
    f.cd -= dt * this.x.D.rate;
    const onScreen = f.x > this.camX + 10 && f.x < this.camX + VW - 10;
    if (!onScreen) return;
    const A = f as any;
    A.down = this.downPose(f, h);
    if (f.kind === 'rifle') {
      if (f.cd <= 0 && !A.aiming) { A.aiming = 0.55; f.kneel = !f.fixed && Math.random() < 0.35; this.glint(f, 0.55); }
      if (A.aiming) { A.aiming -= dt; f.vx = 0; if (A.aiming <= 0) { A.aiming = 0; this.foeShoot(f, h, 360); if (A.bounty === 'sal' || A.bounty === 'lou' || A.bounty === 'morrow' || A.bounty === 'deacon' || A.bounty === 'silk') { this.x.after(0.13, () => { if (!f.dead) this.foeShoot(f, h, 380, -0.08); }); this.x.after(0.26, () => { if (!f.dead) this.foeShoot(f, h, 380, 0.08); }); } f.cd = rnd(1.5, 2.6); A.post = 0.35; } }
      if (A.post) { A.post = Math.max(0, A.post - dt); if (!A.post) f.kneel = false; }
    } else if (f.kind === 'bomb') {
      if (f.cd <= 0 && !A.aiming && Math.abs(dx) < 560) { A.aiming = 0.6; }
      if (A.aiming) { A.aiming -= dt; f.vx = 0; if (A.aiming <= 0) { A.aiming = 0; A.post = 0.3; this.throwDynamite(f, h); f.cd = rnd(2, 3); } }
      if (A.post) A.post = Math.max(0, A.post - dt);
    } else if (f.kind === 'knife') {
      if (f.cd <= 0 && Math.abs(dx) < 380) {
        if (Math.random() < 0.35 && f.onGround && !f.plat) { f.vy = -620; f.onGround = false; f.vx = Math.sign(dx) * 260; A.leap = 1; }
        else { A.post = 0.3; const m = f.y - 70; this.bullets.push({ x: f.x + f.face * 40, y: m, vx: f.face * 560, vy: (h.y - 60 - m) * 0.4, life: 1.4, dmg: 1, pierce: false, foe: true, kind: 'knife', hit: new Set(), r: 8, t: 0 }); sfx.knife(); }
        f.cd = rnd(1.1, 1.9);
      }
      if (A.post) A.post = Math.max(0, A.post - dt);
      if (f.onGround) A.leap = 0;
      // touching a hero hurts
      if (Math.abs(dx) < 30 && Math.abs(h.y - f.y) < 50) this.hurtHero(h, f.x);
    } else if (f.kind === 'brute') {
      if (f.cd <= 0 && !A.aiming && Math.abs(dx) < 520) { A.aiming = 0.7; this.glint(f, 0.7); }
      if (A.aiming) { A.aiming -= dt; f.vx = 0; if (A.aiming <= 0) { A.aiming = 0; A.post = 0.45; if ((A.bounty === 'jim' || A.bounty === 'pete' || A.bounty === 'toro' || A.bounty === 'bertha' || A.bounty === 'krupp') && (A.alt = !A.alt)) this.throwDynamite(f, h); else { for (const a of [-0.18, 0, 0.18]) this.foeShoot(f, h, 430, a, 'pellet'); this.shake = 4; sfx.shotgun(); } f.cd = rnd(2, 2.8); } }
      if (A.post) A.post = Math.max(0, A.post - dt);
    }
  }
  updRider(f: Foe, h: Hero, dt: number) {
    f.x += f.vx * dt; f.face = f.vx > 0 ? 1 : -1;
    if (Math.random() < 0.3) this.dust(f.x - f.face * 40, f.y);
    f.cd -= dt;
    if (f.cd <= 0 && f.x > this.camX && f.x < this.camX + VW) { this.foeShoot(f, h, 420, 0, 'bullet', f.y - 115); f.cd = this.bf?.ride ? rnd(1.6, 2.4) : rnd(0.7, 1.1); }
    if ((f.vx < 0 && f.x < this.camX - 150) || (f.vx > 0 && f.x > this.camX + VW + 150)) f.state = 'gone';
    if (!this.bf?.ride) for (const hh of this.heroes) if (hh.alive && Math.abs(hh.x - f.x) < 45 && hh.y > f.y - 70) this.hurtHero(hh, f.x);
  }
  // outlaws on roofs and balconies use the aim-down poses (foesdown sheet) when the hero is well below them
  downPose(f: Foe, h: Hero): number {
    if (!ART.atlas.foesdown || !['rifle', 'brute', 'knife', 'bomb'].includes(f.kind)) return -1;
    const dx = Math.abs(h.x - f.x), dy = (h.y - 60) - (f.y - 80); if (dy < 60) return -1;
    const ang = Math.atan2(dy, dx); if (ang < 0.3) return -1;
    if (f.kind === 'rifle') return f.kneel ? 2 : ang > 0.95 ? 1 : 0;
    return f.kind === 'brute' ? 4 : f.kind === 'knife' ? 6 : 7;
  }
  foeShoot(f: Foe, h: Hero, speed: number, spread = 0, kind = 'bullet', fromY?: number) {
    const down = (f as any).down ?? -1;
    const at = down >= 0 ? ART.atlas.foesdown : f.kind === 'rider' ? ART.atlas.rider : f.kind === 'boss' ? ART.atlas.boss : ART.atlas.foes;
    const D = f.d; const fr = down >= 0 ? down : f.kneel ? D.alt : D.aim;
    const ms = (down >= 4 && down <= 5 ? 1.18 : 1) * f.scale;
    const m0 = BOSS2_KINDS.has(f.kind) ? (f.kind === 'thorne' ? [-96, -72] : f.kind === 'ezekiel' ? [-78, -84] : [-70, -86]) : at?.muzzle[String(fr)] || [-60, -80]; const m = [m0[0] * ms, m0[1] * ms];
    const mx = f.x + (f.face < 0 ? m[0] : -m[0]), my = fromY ?? f.y + m[1] + f.popY;
    const tx = h.x, ty = h.y - (h.pad.y > 0.5 && h.onGround ? 40 : 70);
    let a = Math.atan2(ty - my, tx - mx) + spread;
    // only aim within a cone in front
    const fwd = f.face > 0 ? 0 : Math.PI; let da = Math.atan2(Math.sin(a - fwd), Math.cos(a - fwd)); const lim = down >= 0 ? 1.3 : 0.9; da = clamp(da, -lim, lim); a = fwd + da;
    speed *= this.x.D.bspd;
    this.bullets.push({ x: mx, y: my, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: kind === 'pellet' ? 0.7 : 2.2, dmg: 1, pierce: false, foe: true, kind, hit: new Set(), r: kind === 'pellet' ? 5 : 6, t: 0 });
    this.flashAt(mx, my, Math.cos(a), Math.sin(a), kind === 'pellet' ? 1.3 : 0.9);
    if (kind === 'bullet') sfx.foeShot();
  }
  throwDynamite(f: Foe, h: Hero) {
    const sx = f.x + f.face * 20, sy = f.y - 100 + f.popY; const T = 1.0;
    const tx = h.x + rnd(-40, 40) + h.vx * 0.5; const ty = h.plat ? h.plat.y : GROUND;
    const vx = (tx - sx) / T, vy = (ty - sy - 0.5 * G * 0.55 * T * T) / T;
    const b: Bullet = { x: sx, y: sy, vx, vy, life: 4, dmg: 2, pierce: false, foe: true, kind: 'dyn', hit: new Set(), r: 10, t: 0, grav: G * 0.55, fuse: 1.7 };
    // a boss's dynamite shows where it will land, then how far the blast reaches
    if (BOSS2_KINDS.has(f.kind)) { (b as any).mx = tx; (b as any).my = ty; }
    this.bullets.push(b); sfx.fuse();
  }
  // a lit powder keg rolled along the ground (the Ashford Sisters): jump it, or shoot it and it blows up on them
  rollKeg(x: number, vx: number) {
    this.bullets.push({ x, y: GROUND - 22, vx, vy: 0, life: 4, dmg: 2, pierce: false, foe: true, kind: 'rkeg', hit: new Set(), r: 22, t: 0 }); sfx.fuse();
  }
  updBoss(f: Foe, dt: number) { if (this.bf) this.bf.updBoss(f, dt); }
  startBoss() {
    if (this.boss) return;
    if (STAGE.boss !== 'boss') { this.bossIntro = 1; this.bullets = this.bullets.filter((b) => !b.foe); this.b2 = new Boss2(this, STAGE.boss); this.boss = this.b2.main; this.banner = null; return; }
    this.bossIntro = 1;
    const depot = this.blds.find((b) => b.key === 'depot');
    const roof = this.plats.find((p) => p.x0 > BOSS_X - 50 && p.y < GROUND - 100);
    const f = new Foe('boss', roof ? (roof.x0 + roof.x1) / 2 : BOSS_X + VW - 200, roof ? roof.y : GROUND);
    f.plat = roof || null; f.state = 'intro'; f.fade = 0; f.face = -1; this.boss = f; this.foes.push(f);
    this.bullets = this.bullets.filter((b) => !b.foe);
    this.bf = new BossFight(this, f); this.banner = null;
    void depot;
  }

  hitFoe(f: Foe, dmg: number, by: Hero | undefined, kb: number) {
    if (f.dead || f.state === 'intro' || (this.bf && this.bf.invulnerable(f)) || this.sal.invulnerable(f)) return;
    if (this.b2 && BOSS2_KINDS.has(f.kind) && (this.b2.invulnerable(f) || this.b2.parry(f, by))) return;
    if (by) { this.x.stats.hits++; dmg = this.x.teamHit(f, by, dmg); }
    // B3: caught reloading, every hit on Gideon counts double
    if (f.kind === 'boss' && this.bf && this.bf.reloading(f)) {
      dmg *= 2; const A = f as any;
      if ((A.x2 = (A.x2 || 0) - 1) <= 0) { A.x2 = 4; this.msg('x2', f.x + rnd(-30, 30), f.y - 140 - rnd(0, 30), '#ffd36b', 0.6); }
      this.spark(f.x + rnd(-14, 14), f.y - rnd(50, 110), 3);
    }
    if (this.b2 && BOSS2_KINDS.has(f.kind)) { const mul = this.b2.dmgMul(f); if (mul > 1) { dmg *= mul; if (Math.random() < 0.3) this.msg('x2', f.x + rnd(-30, 30), f.y - 140 - rnd(0, 30), '#7affb0', 0.6); } }
    f.hp -= dmg; f.flash = 0.12;
    // he can't be finished in town (he escapes onto the train at 40%), and on the train only the duel finishes him
    if (f.kind === 'boss' && this.bf && !this.bf.escaped) f.hp = Math.max(Math.round(FOE.boss.hp * 0.37), f.hp);
    if (f.kind === 'boss' && this.bf && this.bf.chase && !this.bf.duelDone) f.hp = Math.max(1, f.hp);
    this.freeze = Math.max(this.freeze, f.hp <= 0 ? (isBoss(f) ? 0.25 : 0.075) : dmg >= 3 ? 0.05 : 0.025);
    if (f.kind === 'boss') {
      if (by && this.bf) this.bf.dmg(by, dmg);
      if (this.bf && f.hp > 0) this.bf.hurt(f, dmg);
      if (f.hp <= 0) { f.state = 'dying'; f.st = 0; f.vy = -300; f.vx = kb * 0.3; f.onGround = false; this.slowmo = 1.4; this.shake = 16; this.award(f, by); sfx.bossDie(); if (this.bf) this.bf.onDeath(by); } else sfx.hit('boss');
      return;
    }
    if (this.b2 && BOSS2_KINDS.has(f.kind)) {
      if (f.hp <= 0) { f.state = 'dying'; f.st = 0; f.vy = -300; f.vx = kb * 0.3; f.onGround = false; this.slowmo = 1.4; this.shake = 16; this.award(f, by); sfx.bossDie(); this.b2.onDeath(f, by); } else { sfx.hit('boss'); this.b2.hurt(f, dmg); }
      return;
    }
    if (f.hp <= 0) {
      f.state = 'dying'; f.st = 0; f.fixed = false; f.kneel = false; if ((f as any).gl) (f as any).gl.life = 0;
      f.vx = kb || (by ? Math.sign(f.x - by.x) * 200 : 0); f.vy = f.popY > 0 || f.kind === 'rider' ? -200 : -320;
      if (f.y < GROUND - 5 && !f.plat) f.plat = null;
      if (f.state === 'dying' && f.popY > 0) f.popY = 0;
      this.award(f, by); sfx.foeDie(f.kind);
      // out in the wind (on the ride and the train) a shot outlaw's hat goes tumbling away behind
      if (this.bf && (this.bf.ride || this.bf.chase) && f.kind !== 'boss') this.parts.push({ x: f.x, y: f.y - (f.d.h * f.scale) * 0.92, vx: -(260 + Math.random() * 220), vy: -(180 + Math.random() * 160), life: 2.2, max: 2.2, kind: 'hat', s: Math.floor(Math.random() * 3), rot: 0, vr: -(6 + Math.random() * 8), g: 520 });
      if (f.kind === 'bomb' && Math.random() < 0.5) this.boom(f.x, f.y - 50, 1, true);
      const A = f as any;
      if (A.bounty) { const B = BOUNTIES[A.bounty]; if (by) by.score += B.reward; this.msg(B.name + ' CAUGHT! +$' + B.reward.toLocaleString('en-US'), f.x, f.y - 160, '#ffd36b', 2.2); this.x.dropWeapon(f.x, f.y - 60); this.drop(f.x + 30, f.y - 60); sfx.fanfare(); }
      else if (f.kind === 'brute' || f.kind === 'gatling' || f.kind === 'shield' ? Math.random() < 0.6 : Math.random() < 0.07) this.x.dropWeapon(f.x, f.y - 60);
      else if (Math.random() < 0.22) this.drop(f.x, f.y - 60);
      if (f.kind === 'gatling') { this.boom(f.x, f.y - 50, 1, false); f.vx = 0; f.vy = 0; }
    } else {
      sfx.hit(f.kind); const A = f as any;
      // a shot that lands while an outlaw is lining up spoils his aim; a brute only breaks when he's caught late in the wind-up
      const late = A.aiming > 0 && A.aiming < (f.kind === 'brute' ? 0.35 : 0.4);
      if (A.gl && (f.kind !== 'brute' || late)) A.gl.life = 0;
      if (f.kind !== 'brute' && f.kind !== 'rider') { if (A.aiming > 0 && by) { by.score += 50; this.msg('INTERRUPTED!', f.x, f.y - f.d.h - 30, '#ffe08a', 0.7); } f.vx = 0; A.aiming = 0; f.cd = Math.max(f.cd, 0.35); }
      else if (f.kind === 'brute' && late && by && !A.bounty) { A.aiming = 0; f.cd = Math.max(f.cd, 0.8); f.stun = Math.max(f.stun, 0.45); by.score += 100; this.msg('BROKEN!', f.x, f.y - f.d.h - 30, '#ffe08a', 0.8); this.freeze = Math.max(this.freeze, 0.06); }
    }
  }
  award(f: Foe, by?: Hero) {
    let val = f.d.score;
    if (by && !isBoss(f)) { this.x.onKill(by); val = Math.round(val * this.x.mult(by)); }
    if (by) { by.score += val; by.kills++; by.pips = Math.min(3, by.pips + (isBoss(f) ? 0 : 0.2)); }
    this.msg('$' + val + (by && by.combo >= 5 ? ' x' + this.x.mult(by).toFixed(1) : ''), f.x, f.y - f.d.h - 10, '#ffe08a', 0.9);
  }
  drop(x: number, y: number) {
    const r = Math.random(); const want = this.heroes.some((h) => h.alive && !h.out && !h.longR);
    const kind: Pickup['kind'] = r < 0.52 ? 'money' : r < 0.74 ? 'pip' : r < 0.9 || !want ? 'heart' : 'range';
    this.pickups.push({ x, y, vy: -320, kind, val: kind === 'money' ? 500 : 1, t: 0, onGround: false });
  }
  updPickups(dt: number) {
    for (const p of this.pickups) {
      p.t += dt;
      if (!p.onGround) { p.vy += G * dt; p.y += p.vy * dt; let floor = GROUND; for (const pl of this.plats) if (p.x >= pl.x0 && p.x <= pl.x1 && p.y - p.vy * dt <= pl.y && p.y >= pl.y) floor = Math.min(floor, pl.y); if (p.y >= floor) { p.y = floor; p.onGround = true; } }
      for (const h of this.heroes) if (h.alive && h.state !== 'downed' && Math.abs(h.x - p.x) < 34 && Math.abs(h.y - 40 - (p.y - 16)) < 70) {
        p.t = 99;
        if (p.kind === 'money') { h.score += p.val; this.msg('+$' + p.val, p.x, p.y - 40, '#ffe08a', 1); sfx.coin(); }
        if (p.kind === 'pip') { h.pips = Math.min(3, h.pips + 1); this.msg('SPECIAL +1', p.x, p.y - 40, '#7ad6ff', 1); sfx.coin(); }
        if (p.kind === 'heart') { h.hp = Math.min(h.maxHp, h.hp + 1); this.msg('HEALTH +1', p.x, p.y - 40, '#ff7a7a', 1); sfx.coin(); }
        if (p.kind === 'range') { h.longR = true; this.msg('LONG BARREL! MORE RANGE', p.x, p.y - 40, '#ffd36b', 1.4); sfx.rack(); }
        if (p.kind === 'gun') this.x.giveWeapon(h, (['scatter', 'repeater', 'dynb'] as const)[p.val]);
      }
    }
    this.pickups = this.pickups.filter((p) => p.t < 12);
  }

  // ------------------------------------------------------------ bullets
  updBullets(dt: number) {
    for (const b of this.bullets) {
      b.t += dt; b.life -= dt;
      if (b.grav) b.vy += b.grav * dt;
      const ox = b.x, oy = b.y;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.kind === 'joker') { const J = b as any; const k = Math.min(1, b.t / J.T); b.x = J.ox + J.dir * J.D * Math.sin(Math.PI * k); b.y = J.oy + J.dy * Math.sin(Math.PI * k) - 50 * Math.sin(2 * Math.PI * k); if (k >= 1) b.life = 0; }
      if (b.kind === 'rkeg') {
        b.y = GROUND - 22; if (Math.random() < 0.5) this.parts.push({ x: b.x, y: b.y - 22, vx: rnd(-30, 30), vy: rnd(-70, -30), life: 0.3, max: 0.3, kind: 'spark', s: 2 });
        if (Math.random() < 0.3) this.dust(b.x, GROUND);
        const hit = this.heroes.find((h) => h.alive && !h.iframe && !h.out && Math.abs(h.x - b.x) < 30 && h.y > GROUND - 46);
        const edge = this.b2 && (b.x < this.b2.x0 - 20 || b.x > this.b2.x1 + 20);
        if (hit || edge || b.life < 0.05) { b.life = 0; this.boom(b.x, b.y, 1.1, true); }
        continue;
      }
      if (b.kind === 'dyn' || b.kind === 'ace' || b.kind === 'hdyn') {
        b.fuse! -= dt;
        if (b.kind === 'hdyn' && b.fuse! > 0 && this.foes.some((f) => !f.dead && f.fade > 0.5 && f.state !== 'intro' && !(this.bf && this.bf.invulnerable(f)) && (() => { const q = f.box(); return b.x > q.x0 - 8 && b.x < q.x1 + 8 && b.y > q.y0 && b.y < q.y1 + 8; })())) b.fuse = 0;
        if (Math.random() < 0.6) this.parts.push({ x: b.x, y: b.y - 8, vx: rnd(-30, 30), vy: rnd(-60, -20), life: 0.3, max: 0.3, kind: 'spark', s: 2 });
        let floor = GROUND; for (const pl of this.plats) if (b.x >= pl.x0 && b.x <= pl.x1 && oy <= pl.y && b.y >= pl.y) floor = pl.y;
        if (b.y >= floor && b.vy > 0) { b.y = floor; b.vy = b.bounced ? 0 : -b.vy * 0.25; b.vx *= 0.4; b.bounced = true; }
        if (b.fuse! <= 0) { b.life = 0; this.boom(b.x, b.y - 10, b.kind === 'ace' ? 0.85 : (b as any).big ? 2 : 1.2, true, b.kind === 'hdyn' ? b.owner : undefined); }
        continue;
      }
      if (b.y >= GROUND + 4 && b.vy > 0) { b.life = 0; this.puff(b.x, GROUND, '#c99a62'); continue; }
      if (b.foe) {
        const c = this.covers.find((c) => c.hp > 0 && b.x > c.x - c.w / 2 && b.x < c.x + c.w / 2 && b.y > GROUND - c.h && b.y < GROUND);
        if (c) { b.life = 0; this.hitCover(c, 1); continue; }
        for (const h of this.heroes) {
          // close call: rolling, dashing or sliding through a shot that would have hit = a beat of slow motion and special back
          if (h.alive && h.iframe && h.inv <= 0 && (h.state === 'dash' || h.state === 'roll' || h.state === 'slide') && !(b as any).grazed && b.kind !== 'rkeg') {
            const gx = h.box();
            if (b.x > gx.x0 - b.r - 6 && b.x < gx.x1 + b.r + 6 && b.y > gx.y0 - 30 && b.y < gx.y1 + b.r) {
              (b as any).grazed = true; h.pips = Math.min(3, h.pips + 0.15); h.score += 100; if (this.slowmo < 0.3) this.slowmo = 0.3; this.closeCalls++;
              this.msg('CLOSE CALL!', h.x, h.y - 130, '#8ad8ff', 0.7);
            }
          }
          if (!h.alive || h.iframe) continue;
          const bx = h.box();
          if (b.x > bx.x0 - b.r && b.x < bx.x1 + b.r && b.y > bx.y0 - b.r && b.y < bx.y1 + b.r) { b.life = 0; this.hurtHero(h, b.x - b.vx); this.spark(b.x, b.y); if (b.kind === 'rope') this.x.roped(h, b); }
        }
      } else {
        // shoot dynamite out of the air
        for (const d of this.bullets) if (d.kind === 'rkeg' && d.life > 0 && Math.abs(d.x - b.x) < 26 && Math.abs(d.y - b.y) < 28) { d.life = 0; this.boom(d.x, d.y, 1.1, true, b.owner); if (!b.pierce) b.life = 0; this.msg('KEG SHOT!', d.x, d.y - 50, '#7affb0', 0.9); if (b.owner) b.owner.score += 100; }
        for (const d of this.bullets) if ((d.kind === 'dyn' || d.kind === 'ace') && d.life > 0 && Math.hypot(d.x - b.x, d.y - b.y) < 22) { d.life = 0; this.boom(d.x, d.y, 1.2, true); if (!b.pierce) b.life = 0; this.msg('NICE SHOT!', d.x, d.y - 50, '#7affb0', 0.9); if (b.owner) b.owner.score += 50; }
        // knock enemy cards / knives out of the air
        for (const d of this.bullets) if (d.foe && (d.kind === 'card' || d.kind === 'knife' || d.kind === 'rope') && d.life > 0 && Math.hypot(d.x - b.x, d.y - b.y) < (d.kind === 'rope' ? 24 : 16)) { d.life = 0; this.spark(d.x, d.y); if (d.kind === 'rope') this.msg('CUT!', d.x, d.y - 30, '#7affb0', 0.7); }
        for (const f of this.foes) {
          if (f.dead || b.hit.has(f) || f.state === 'door' || f.fade < 0.5 || f.state === 'intro' || (this.bf && this.bf.invulnerable(f))) continue;
          // a boss mid-dodge: the shot goes straight past
          if (this.b2 && BOSS2_KINDS.has(f.kind) && this.b2.invulnerable(f)) continue;
          if (this.sal.invulnerable(f)) continue;
          const bx = f.box();
          if (segHit(ox, oy, b.x, b.y, bx.x0 - b.r, bx.y0 - b.r, bx.x1 + b.r, bx.y1 + b.r)) {
            if (this.x.blocked(f, b)) { b.hit.add(f); if (!b.pierce || true) { b.life = 0; break; } }
            const close = b.kind === 'pellet3' ? (b.t < 0.09 ? 3 : b.t < 0.2 ? 2 : 1) : 0;
            b.hit.add(f); this.spark(b.x, b.y, close >= 2 ? 6 : 4, Math.sign(b.vx)); this.hitFoe(f, close ? (isBoss(f) ? Math.min(close, 2) : close) : b.dmg, b.owner, Math.sign(b.vx) * (close ? 120 + close * 80 : 150));
            if (!b.pierce) { b.life = 0; break; }
          }
        }
      }
      if (b.life > 0 && this.x.bullet(b, ox)) b.life = 0;
      if (b.life > 0 && this.life.bullet(b, ox, oy)) b.life = 0;
      if (b.life > 0 && this.bf && this.bf.bullet(b, ox, oy)) b.life = 0;
      if (b.x < this.camX - 80 || b.x > this.camX + VW + 80 || b.y < -80) b.life = 0;
    }
    this.bullets = this.bullets.filter((b) => b.life > 0);
  }
  hitCover(c: Cover, dmg: number) {
    c.hp -= dmg; c.hitT = 0.15;
    const top = GROUND - c.h;
    for (let i = 0; i < 4; i++) this.parts.push({ x: c.x + rnd(-c.w / 3, c.w / 3), y: top + rnd(5, c.h * 0.6), vx: rnd(-160, 160), vy: rnd(-260, -80), life: rnd(0.4, 0.7), max: 0.7, kind: 'chip', s: rnd(2, 4), g: 1200, rot: rnd(0, 6), vr: rnd(-12, 12) });
    if (c.hp > 0) { sfx.wood(false); return; }
    sfx.wood(true); this.shake = Math.max(this.shake, 5);
    for (let i = 0; i < 12; i++) this.parts.push({ x: c.x + rnd(-c.w / 2, c.w / 2), y: top + rnd(0, c.h), vx: rnd(-260, 260), vy: rnd(-420, -120), life: rnd(0.6, 1.1), max: 1.1, kind: 'plank', s: rnd(5, 11), g: 1300, rot: rnd(0, 6), vr: rnd(-12, 12) });
    for (let i = 0; i < 4; i++) this.parts.push({ x: c.x + rnd(-20, 20), y: GROUND - rnd(10, c.h), vx: rnd(-40, 40), vy: rnd(-70, -20), life: rnd(0.6, 1), max: 1, kind: 'smoke', s: rnd(10, 18), col: '#caa070' });
    this.plats = this.plats.filter((p) => p !== c.plat);
    for (const h of this.heroes) if (h.plat === c.plat) { h.plat = null; h.onGround = false; }
    for (const f of this.foes) if (f.plat === c.plat) { f.plat = null; f.onGround = false; }
    if (Math.random() < 0.45) this.drop(c.x, top);
  }
  boom(x: number, y: number, s: number, hurts: boolean, by?: Hero) {
    for (const c of this.covers) if (c.hp > 0 && Math.abs(c.x - x) < 80 * s + c.w / 2 && y > GROUND - c.h - 90) this.hitCover(c, 9);
    sfx.boom(); this.shake = Math.max(this.shake, 12 * s); this.life.boom(x, y, s);
    this.parts.push({ x, y, vx: 0, vy: 0, life: 0.5, max: 0.5, kind: 'boom', s: 70 * s });
    for (let i = 0; i < 14; i++) this.parts.push({ x, y, vx: rnd(-260, 260), vy: rnd(-420, -60), life: rnd(0.5, 1), max: 1, kind: 'debris', s: rnd(2, 5), g: 1200, rot: rnd(0, 6), vr: rnd(-10, 10) });
    for (let i = 0; i < 8; i++) this.parts.push({ x: x + rnd(-30, 30), y: y + rnd(-30, 10), vx: rnd(-40, 40), vy: rnd(-80, -20), life: rnd(0.8, 1.4), max: 1.4, kind: 'smoke', s: rnd(18, 34) });
    if (!hurts) return;
    const R = 80 * s;
    if (!by) for (const h of this.heroes) if (h.alive && Math.hypot(h.x - x, h.y - 45 - y) < R) this.hurtHero(h, x);
    for (const f of this.foes) if (!f.dead && Math.hypot(f.x - x, f.y - 50 - y) < R + (f.kind === 'gatling' ? 40 : 0)) {
      if (isBoss(f)) { if (by) this.hitFoe(f, 4, by, 0); continue; }
      if (f.kind === 'shield' && (f as any).door > 0) this.x.breakDoor(f);
      this.hitFoe(f, by ? 6 : 4, by, Math.sign(f.x - x) * 260);
    }
    for (const k of this.x.kegs) if (!k.dead && Math.abs(k.x - x) < R + 10 && Math.abs(k.y - 32 - y) < R + 30) this.x.after(0.2, () => { if (!k.dead) this.x.blowKeg(k, by); });
  }

  // ------------------------------------------------------------ particles
  flashAt(x: number, y: number, vx: number, vy: number, s: number) { this.parts.push({ x, y, vx, vy, life: 0.07, max: 0.07, kind: 'flash', s }); this.parts.push({ x: x + vx * 10, y: y + vy * 10, vx: vx * 40 + rnd(-10, 10), vy: vy * 40 - 30, life: 0.6, max: 0.6, kind: 'smoke', s: 8 * s }); }
  shell(x: number, y: number, dir: number) { this.parts.push({ x, y, vx: dir * rnd(60, 140), vy: rnd(-260, -160), life: 0.9, max: 0.9, kind: 'shell', s: 3, g: 1400, rot: 0, vr: rnd(-20, 20) }); }
  // small gold star hit sparks (the Harlow Heat look), not big white comic bursts
  // given the bullet's direction the stars fly on along it in a fan (where the shot was going), not all round
  spark(x: number, y: number, n = 4, dir = 0) {
    this.parts.push({ x, y, vx: 0, vy: 0, life: 0.1, max: 0.1, kind: 'pop', s: 1 });
    for (let i = 0; i < n; i++) { const a = dir ? (dir > 0 ? 0 : Math.PI) + rnd(-0.7, 0.5) * (dir > 0 ? 1 : -1) : rnd(0, Math.PI * 2), sp = rnd(90, 200) * (dir ? 1.4 : 1); this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: rnd(0.22, 0.36), max: 0.36, kind: 'star', s: rnd(3.5, 6), rot: rnd(0, 6), vr: rnd(-9, 9), g: 500 }); }
  }
  dust(x: number, y: number) { for (let i = 0; i < 3; i++) this.parts.push({ x: x + rnd(-10, 10), y: y - 4, vx: rnd(-50, 50), vy: rnd(-40, -10), life: rnd(0.4, 0.7), max: 0.7, kind: 'smoke', s: rnd(6, 12), col: '#caa070' }); }
  puff(x: number, y: number, col: string) { for (let i = 0; i < 3; i++) this.parts.push({ x, y: y - 3, vx: rnd(-40, 40), vy: rnd(-90, -30), life: 0.35, max: 0.35, kind: 'smoke', s: 5, col }); }
  // the aim tell: a twinkle on the gun for as long as he lines up (Part kind 'glint', drawn in main.ts)
  glint(f: Foe, T: number) { const sc = f.scale || 1; const P: Part = { x: f.x + f.face * 50 * sc, y: f.y - 84 * sc + (f.popY || 0) - (f.kneel ? -18 * sc : 0), vx: 0, vy: 0, life: T, max: T, kind: 'glint', s: 22 }; this.parts.push(P); (f as any).gl = P; }
  msg(text: string, x: number, y: number, col: string, t: number) { this.msgs.push({ text, x, y, col, t }); }
  updParts(dt: number) {
    for (const p of this.parts) { p.life -= dt; if (p.g) p.vy += p.g * dt; if (p.kind !== 'flash' && p.kind !== 'tracer') { p.x += p.vx * dt; p.y += p.vy * dt; } if (p.rot !== undefined) p.rot += (p.vr || 0) * dt; if (p.kind === 'shell' && p.y > GROUND) { p.y = GROUND; p.vy *= -0.4; p.vx *= 0.5; } }
    this.parts = this.parts.filter((p) => p.life > 0);
  }
}
function segHit(x0: number, y0: number, x1: number, y1: number, bx0: number, by0: number, bx1: number, by1: number) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 10));
  for (let i = 0; i <= steps; i++) { const x = x0 + (x1 - x0) * i / steps, y = y0 + (y1 - y0) * i / steps; if (x >= bx0 && x <= bx1 && y >= by0 && y <= by1) return true; }
  return false;
}
export { FOE, rnd, clamp };
export { drawFrame, drawFrameX, silhouette };
