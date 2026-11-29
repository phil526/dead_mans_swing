// The computer-controlled partner: follows the player, picks off the nearest outlaw (aiming up, down, or kneeling on a
// ledge), hops out of the way of bullets and dynamite, keeps up over gaps and roofs, and drops back in if left behind.
import type { Game, Hero, Foe } from './game';
import { isBoss } from './game';
import type { Pad } from './input';
import { blankPad } from './input';
import { GROUND } from './level';

const VW = 960;
interface Brain { t: number; fire: boolean; prev: Pad; lost: number; outT: number; dodged: WeakSet<object>; spT: number; jumpHeld: number; duelReact: number }
const brains = new WeakMap<Hero, Brain>();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function targetOf(g: Game, h: Hero): Foe | null {
  let best: Foe | null = null, bd = 1e9;
  for (const f of g.foes) {
    if (f.dead || f.state === 'gone' || f.state === 'intro' || f.state === 'escape') continue;
    if (g.bf && g.bf.invulnerable(f)) continue;
    if (f.x < g.camX + 10 || f.x > g.camX + VW - 10) continue;
    const d = Math.abs(f.x - h.x) + Math.abs(f.y - h.y) * 0.6;
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

export function cpuPad(g: Game, h: Hero, dt: number): Pad {
  let B = brains.get(h);
  if (!B) { B = { t: 0, fire: false, prev: blankPad(), lost: 0, outT: 0, dodged: new WeakSet(), spT: 6, jumpHeld: 0, duelReact: rnd(1.0, 1.4) }; brains.set(h, B); }
  B.t += dt; B.spT -= dt;
  // out of lives: the partner rides back in after a short while, as long as you're still going
  const human = g.heroes.find((o) => o !== h && o.devId !== 'cpu' && !o.out) || null;
  if (h.out) { B.outT += dt; if (B.outT > 4 && human && !g.over) { h.out = false; h.lives = 2; h.alive = false; h.respawnT = 0.1; B.outT = 0; g.msg(h.def.name + ' IS BACK!', g.camX + VW / 2, 180, h.def.col, 1.4); } return edges(B, blankPad()); }
  const p = blankPad();
  if (!h.alive) return edges(B, p);
  const bf = g.bf;
  // the duel: wait for DRAW!, then a human-speed reaction (you always get the first chance)
  if (bf && bf.stage === 'duel' && bf.duel) {
    const D = bf.duel; if (!D.res && D.t > D.cue + B.duelReact) p.fire = true;
    return edges(B, p);
  }
  if (bf && bf.lock) return edges(B, p);
  const lead = human && human.alive ? human : null;
  const tgt = targetOf(g, h);
  const floorY = h.plat ? h.plat.y : GROUND;

  // ---- where to stand
  let wantX = lead ? lead.x - lead.face * 90 : h.x;
  if (tgt) {
    const dx = tgt.x - h.x; const keep = tgt.kind === 'knife' ? 200 : isBoss(tgt) ? 300 : 260;
    const reach = h.id === 'mars' && !h.longR ? 300 : keep + 160; // Mars's shotgun is short-ranged until she finds a long barrel
    if (Math.abs(dx) < Math.min(keep, reach - 100) - 80) wantX = h.x - Math.sign(dx) * 80;
    else if (Math.abs(dx) > reach) wantX = h.x + Math.sign(dx) * 80;
    else wantX = h.x;
    if (lead && Math.abs(wantX - lead.x) > 340) wantX = lead.x + Math.sign(wantX - lead.x) * 340;
  }
  // partner down: get over there and pick them up
  const downed = g.heroes.find((o) => o !== h && o.alive && o.state === 'downed');
  if (downed) wantX = downed.x + (h.x < downed.x ? -20 : 20);
  wantX = Math.max(g.camX + 40, Math.min(g.camX + VW - 40, wantX));
  const mdx = wantX - h.x;
  if (Math.abs(mdx) > (downed ? 10 : 24)) p.x = Math.sign(mdx);

  // ---- shooting
  if (tgt) {
    const tx = tgt.x, ty = tgt.y - tgt.d.h * tgt.scale * 0.55 + tgt.popY;
    const dx = tx - h.x, dy = ty - (h.y - 70);
    const face = dx >= 0 ? 1 : -1;
    const ledge = !!h.plat && h.onGround;
    if (dy < -70) { p.y = -1; p.x = Math.abs(dx) > 90 ? face * 0.4 : 0; }
    else if (dy > 70 && (ledge || !h.onGround)) {
      // below us: Down only crouches on a ledge, so hop and shoot down from the air
      // roughly 45 degrees below: crouch and shoot diagonally down; otherwise hop and shoot down from the air
      if (ledge && Math.abs(dx) > dy * 0.6 && Math.abs(dx) < dy * 1.7) { p.y = 1; p.x = face; p.fire = (B.t % 0.22) < 0.11; return edges(B, p, true); }
      if (ledge) { p.y = 0; p.x = 0; p.fire = false; p.jump = (B.t % 0.7) < 0.12; return edges(B, p, true); }
      p.y = 1; p.x = Math.abs(dx) > 60 ? face * 0.4 : 0;
    } else if (Math.abs(mdx) <= 24) p.x = face * 0.25; // turn to face him without running off
    p.fire = (B.t % 0.22) < 0.11;
    // never shoot through a townsperson
    if (g.life.folk.some((c) => c.state !== 'gone' && Math.sign(c.x - h.x) === face && Math.abs(c.x - h.x) < Math.abs(dx) + 20 && Math.abs(c.y - h.y) < 90 && Math.abs(dy) < 90)) p.fire = false;
    if (h.state === 'normal' && Math.abs(mdx) <= 24 && p.y === 0 && !downed) p.x = face * 0.25;
    // knife men up close: hop over them
    if (tgt.kind === 'knife' && Math.abs(dx) < 80 && Math.abs(tgt.y - h.y) < 40 && h.onGround) p.jump = true;
    // a special when it's busy
    const crowd = g.foes.filter((f) => !f.dead && f.x > g.camX && f.x < g.camX + VW && !isBoss(f)).length;
    if (h.pips >= 1 && B.spT <= 0 && (crowd >= 3 || isBoss(tgt))) { p.special = true; B.spT = rnd(9, 14); }
  }

  // ---- dodging: bullets on a line with us, dynamite landing close
  for (const b of g.bullets) {
    if (!b.foe || B.dodged.has(b)) continue;
    const dx = h.x - b.x; const toward = Math.sign(b.vx) === Math.sign(dx) || Math.abs(b.vx) < 40;
    if (b.kind === 'dyn') { if (Math.abs(dx) < 140) { p.x = Math.sign(dx) || 1; p.fire = false; } continue; }
    if (toward && Math.abs(dx) < 200 && Math.abs(b.y - (h.y - 55)) < 55) { B.dodged.add(b); if (Math.random() < 0.55) { if (h.onGround && Math.random() < 0.6) p.jump = true; else p.move = true; } }
  }

  // ---- keeping up: jump onto the leader's roof, drop off a balcony, hop the gaps between train cars
  if (lead) {
    const up = lead.y < floorY - 80 && Math.abs(lead.x - h.x) < 220;
    if (up && h.onGround) p.jump = true;
    if (up && !h.onGround && h.vy > -60 && h.airJump > 0) p.jump = true;
    if (lead.onGround && lead.y > floorY + 80 && h.plat && !tgt) { p.y = 1; p.jump = true; }
  }
  if (h.plat && h.onGround && p.x !== 0) {
    const edge = p.x > 0 ? h.plat.x1 - h.x : h.x - h.plat.x0;
    const train = !!(bf && bf.chase);
    if (edge < 40 && (train || (lead && Math.sign(lead.x - h.x) === Math.sign(p.x) && lead.y <= h.plat.y + 4))) { p.jump = true; p.y = 0; }
  }
  // on horseback: jump the logs and rocks on the trail
  const R = bf && bf.ride;
  if (R) { if (R.logs.some((L) => L.x - h.x > 30 && L.x - h.x < 170) && h.onGround) p.jump = true; }
  if (p.jump) { B.jumpHeld = 0.16; } else if (B.jumpHeld > 0) { B.jumpHeld -= dt; }

  // ---- left behind or stuck: drop back in beside the player
  const far = lead && (Math.abs(lead.x - h.x) > 620 || h.y > GROUND + 40 || (lead.y < h.y - 160 && Math.abs(lead.x - h.x) < 300));
  B.lost = far ? B.lost + dt : 0;
  if (lead && B.lost > 2.4 && lead.onGround) {
    B.lost = 0; h.x = Math.max(g.camX + 40, Math.min(g.camX + VW - 40, lead.x - lead.face * 70)); h.y = (lead.plat ? lead.plat.y : GROUND) - 260; h.vy = 0; h.vx = 0;
    h.onGround = false; h.plat = null; h.swing = null; h.ladder = null; h.state = 'normal'; h.inv = Math.max(h.inv, 1.2);
  }
  return edges(B, p);
}

// turn held buttons into this frame's presses, like a real pad
function edges(B: Brain, p: Pad, forceDown = false): Pad {
  const q = B.prev;
  p.fireP = p.fire && !q.fire; p.jumpP = p.jump && !q.jump; p.specialP = p.special && !q.special; p.moveP = p.move && !q.move; p.startP = false;
  p.upP = p.y < -0.5 && !(q.y < -0.5); p.downP = (p.y > 0.5 && !(q.y > 0.5)) || (forceDown && p.y > 0.5 && !q.fire);
  p.leftP = p.x < -0.5 && !(q.x < -0.5); p.rightP = p.x > 0.5 && !(q.x > 0.5);
  B.prev = { ...p };
  return p;
}
