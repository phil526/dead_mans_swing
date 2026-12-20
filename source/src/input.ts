// Input: two keyboard layouts, any number of gamepads, and on-screen touch controls.
export interface Pad {
  x: number; y: number;
  fire: boolean; jump: boolean; special: boolean; move: boolean; start: boolean;
  fireP: boolean; jumpP: boolean; specialP: boolean; moveP: boolean; startP: boolean;
  upP: boolean; downP: boolean; leftP: boolean; rightP: boolean;
}
type Raw = { x: number; y: number; fire: boolean; jump: boolean; special: boolean; move: boolean; start: boolean };
const emptyRaw = (): Raw => ({ x: 0, y: 0, fire: false, jump: false, special: false, move: false, start: false });
export const blankPad = (): Pad => ({ x: 0, y: 0, fire: false, jump: false, special: false, move: false, start: false, fireP: false, jumpP: false, specialP: false, moveP: false, startP: false, upP: false, downP: false, leftP: false, rightP: false });

const keys = new Set<string>();
let lastKey: string | null = null;
const navQ: string[] = [];
// raw key presses for the Controls screen, so it can always be driven with arrows / Enter / Escape whatever the bindings
export function takeNav(): string[] { const o = navQ.slice(); navQ.length = 0; return o; }
// Edge on the Xbox: raw controller input instead of the cursor and arrow keys (ignored by every other browser)
try { (navigator as any).gamepadInputEmulation = 'gamepad'; } catch { /* read-only here */ }
export const padCount = () => (navigator.getGamepads ? Array.from(((globalThis as typeof globalThis & { TrocaderoPad?: { read(): ReturnType<Navigator['getGamepads']> } }).TrocaderoPad?.read() ?? navigator.getGamepads())).filter((g) => g && g.connected).length : 0);
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (!e.repeat) { lastKey = e.code; navQ.push(e.code); }
  // a lost key-up (Alt/Cmd/Ctrl held, a window switch) must not leave a direction held down: pressing a direction drops
  // its opposite, and an Alt/Cmd/Ctrl press that isn't one of the player's own keys clears the held set (never Shift)
  for (const k of ['kbA', 'kbB'] as Kind[]) { const B = BIND[k]; for (const [a, o] of [['left', 'right'], ['right', 'left'], ['up', 'down'], ['down', 'up']] as [Act, Act][]) if (B[a]?.includes(e.code)) for (const c of B[o] || []) keys.delete(c as string); }
  if (MODS.has(e.code) && !bound(e.code)) { keys.clear(); return; }
  keys.add(e.code);
});
addEventListener('keyup', (e) => { if (MODS.has(e.code) && !bound(e.code)) keys.clear(); keys.delete(e.code); });
addEventListener('blur', () => keys.clear());
addEventListener('focus', () => keys.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden) keys.clear(); });
const MODS = new Set(['AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'ControlLeft', 'ControlRight', 'OSLeft', 'OSRight']);
const bound = (c: string) => (['kbA', 'kbB'] as Kind[]).some((k) => Object.values(BIND[k]).some((l) => l?.includes(c)));
const K = (...c: string[]) => c.some((k) => keys.has(k));
// ---- remappable bindings (Controls screen). Pads share one layout; each keyboard player has their own.
export type Act = 'fire' | 'jump' | 'move' | 'special' | 'start' | 'up' | 'down' | 'left' | 'right';
export type Kind = 'pad' | 'kbA' | 'kbB';
type Binds = Record<Kind, Partial<Record<Act, (string | number)[]>>>;
// controller default (Xbox names): RT or X shoots, A jumps, B or LT slides / dashes / rolls, Y or a bumper for the special, Menu pauses
const DEFAULTS: Binds = {
  pad: { fire: [7, 2], jump: [0], move: [1, 6], special: [3, 4, 5], start: [9] },
  kbA: { fire: ['KeyJ', 'KeyF'], jump: ['KeyK', 'Space'], special: ['KeyL', 'KeyH'], move: ['KeyI', 'ShiftLeft'], start: ['Enter', 'KeyP', 'Escape'], up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'] },
  kbB: { fire: ['KeyZ', 'Numpad1'], jump: ['KeyX', 'Numpad2'], special: ['KeyC', 'Numpad3'], move: ['KeyV', 'Numpad0'], start: ['Backspace', 'NumpadEnter'], up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'] },
};
const clone = (b: Binds): Binds => JSON.parse(JSON.stringify(b));
export let BIND: Binds = clone(DEFAULTS);
try { const sv = localStorage.getItem('dms_binds_v1'); if (sv) { const o = JSON.parse(sv); for (const k of ['pad', 'kbA', 'kbB'] as Kind[]) if (o[k]) BIND[k] = { ...BIND[k], ...o[k] }; } } catch { /* storage blocked */ }
function saveBinds() { try { localStorage.setItem('dms_binds_v1', JSON.stringify(BIND)); } catch { /* storage blocked */ } }
export function resetBinds(kind: Kind) { BIND[kind] = clone(DEFAULTS)[kind]; saveBinds(); }
// give an action a new input; whatever had it before swaps to this action's old first input
export function setBind(kind: Kind, act: Act, v: string | number) {
  const B = BIND[kind]; const old = (B[act] || [])[0];
  for (const a of Object.keys(B) as Act[]) if (a !== act && B[a]!.includes(v)) { B[a] = B[a]!.filter((x) => x !== v); if (!B[a]!.length && old !== undefined) B[a] = [old]; }
  B[act] = [v]; saveBinds();
}
const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'L-STICK', 'R-STICK', 'D-UP', 'D-DOWN', 'D-LEFT', 'D-RIGHT', 'HOME'];
export function bindName(v: string | number) {
  if (typeof v === 'number') return PAD_NAMES[v] || 'BUTTON ' + v;
  return v.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'NUM ').replace(/^Arrow(.*)$/, '$1 ARROW').replace('ShiftLeft', 'L-SHIFT').replace('ShiftRight', 'R-SHIFT').replace('ControlLeft', 'L-CTRL').replace('ControlRight', 'R-CTRL').replace('Backspace', 'BKSP').toUpperCase();
}
export function bindLabel(kind: Kind, act: Act) { return (BIND[kind][act] || []).map(bindName).join(' / ') || '-'; }
// the Controls screen asks for the next press of a key or a controller button
const padPrev = new Map<number, boolean[]>();
export function capture(kind: Kind): string | number | null {
  if (kind === 'pad') {
    const gps = navigator.getGamepads ? ((globalThis as typeof globalThis & { TrocaderoPad?: { read(): ReturnType<Navigator['getGamepads']> } }).TrocaderoPad?.read() ?? navigator.getGamepads()) : [];
    for (const gp of gps) {
      if (!gp || !gp.connected) continue;
      const now = gp.buttons.map((b) => b.pressed); const prev = padPrev.get(gp.index) || now.map(() => true); padPrev.set(gp.index, now);
      for (let i = 0; i < now.length; i++) if (now[i] && !prev[i]) return i;
    }
    return null;
  }
  const k = lastKey; lastKey = null; return k;
}
export function captureReset() { lastKey = null; padPrev.clear(); const gps = navigator.getGamepads ? ((globalThis as typeof globalThis & { TrocaderoPad?: { read(): ReturnType<Navigator['getGamepads']> } }).TrocaderoPad?.read() ?? navigator.getGamepads()) : []; for (const gp of gps) if (gp) padPrev.set(gp.index, gp.buttons.map((b) => b.pressed)); }
const KB = (kind: Kind): Raw => {
  const B = BIND[kind]; const on = (a: Act) => (B[a] || []).some((c) => keys.has(c as string));
  return { x: (on('right') ? 1 : 0) - (on('left') ? 1 : 0), y: (on('down') ? 1 : 0) - (on('up') ? 1 : 0), fire: on('fire'), jump: on('jump'), special: on('special'), move: on('move'), start: on('start') };
};
const KB_A = () => KB('kbA');
const KB_B = () => KB('kbB');

// ---- touch ----
// joystick (default) or a fixed see-through D-pad, picked on the title or pause menu and kept in this browser
export const touchPref = { dpad: false };
try { touchPref.dpad = localStorage.getItem('dms_dpad_v1') === '1'; } catch { /* storage blocked */ }
export function chooseDpad(on: boolean) { touchPref.dpad = on; try { localStorage.setItem('dms_dpad_v1', on ? '1' : '0'); } catch { /* storage blocked */ } applyDpad(); }
export const touch = { active: false, x: 0, y: 0, fire: false, jump: false, special: false, move: false, start: false };
let touchRoot: HTMLElement | null = null;
// show the joystick or the D-pad, as chosen in the settings
export function applyDpad() { touchRoot?.classList.toggle('dp', !!touchPref.dpad); }
export function initTouch(root: HTMLElement) {
  touchRoot = root; applyDpad();
  const zone = root.querySelector('.zone') as HTMLElement;
  const stick = root.querySelector('.stick') as HTMLElement;
  const knob = root.querySelector('.knob') as HTMLElement;
  let stickId = -1, ox = 0, oy = 0;
  const R = 62;
  const show = () => { if (!touch.active) { touch.active = true; root.hidden = false; } };
  addEventListener('touchstart', show, { passive: true });
  const placeStick = () => { const r = stick.getBoundingClientRect(); stick.style.left = (ox - r.width / 2) + 'px'; stick.style.top = (oy - r.height / 2) + 'px'; stick.style.bottom = 'auto'; };
  // D-pad mode (settings): a fixed, see-through cross at bottom left; the thumb's angle from its centre gives 8 digital directions
  const dpad = root.querySelector('.dpad') as HTMLElement, arms = dpad ? Array.from(dpad.querySelectorAll('i')) as HTMLElement[] : [];
  const setDpad = (t: Touch) => {
    const r = dpad.getBoundingClientRect(), dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
    let x = 0, y = 0;
    if (Math.hypot(dx, dy) > r.width * 0.12) { const s = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)); x = Math.round(Math.cos(s * Math.PI / 4)); y = Math.round(Math.sin(s * Math.PI / 4)); }
    touch.x = x; touch.y = y; showArms(x, y);
  };
  const showArms = (x: number, y: number) => { for (const a of arms) a.classList.toggle('on', (a.className.startsWith('u') && y < 0) || (a.className.startsWith('d') && y > 0) || (a.className.startsWith('l') && x < 0) || (a.className.startsWith('r') && x > 0)); };
  const setStick = (t: Touch) => {
    if (touchPref.dpad && dpad) { setDpad(t); return; }
    let dx = t.clientX - ox, dy = t.clientY - oy;
    const d = Math.hypot(dx, dy);
    if (d > R) { ox = t.clientX - dx / d * R; oy = t.clientY - dy / d * R; dx = dx / d * R; dy = dy / d * R; placeStick(); }
    const m = Math.hypot(dx, dy) / R, dead = 0.18;
    if (m < dead) { touch.x = touch.y = 0; } else { const k = Math.min(1, (m - dead) / 0.5) / m; touch.x = (dx / R) * k; touch.y = (dy / R) * k; }
    knob.style.transform = `translate(${dx * 0.62}px, ${dy * 0.62}px)`;
  };
  zone.addEventListener('touchstart', (e) => {
    e.preventDefault(); if (stickId >= 0) return;
    const t = e.changedTouches[0]; stickId = t.identifier; ox = t.clientX; oy = t.clientY;
    if (!touchPref.dpad) { placeStick(); stick.style.opacity = '1'; } setStick(t);
  }, { passive: false });
  addEventListener('touchmove', (e) => { for (const t of Array.from(e.changedTouches)) if (t.identifier === stickId) setStick(t); }, { passive: true });
  const endStick = (e: TouchEvent) => { for (const t of Array.from(e.changedTouches)) if (t.identifier === stickId) { stickId = -1; touch.x = touch.y = 0; showArms(0, 0); knob.style.transform = ''; stick.style.left = ''; stick.style.top = ''; stick.style.bottom = ''; stick.style.opacity = ''; } };
  addEventListener('touchend', endStick); addEventListener('touchcancel', endStick);
  root.querySelectorAll<HTMLElement>('[data-btn]').forEach((b) => {
    const k = b.dataset.btn as 'fire' | 'jump' | 'special' | 'move' | 'start';
    const on = (e: Event) => { e.preventDefault(); touch[k] = true; b.classList.add('on'); };
    const off = (e: Event) => { e.preventDefault(); touch[k] = false; b.classList.remove('on'); };
    b.addEventListener('touchstart', on, { passive: false }); b.addEventListener('touchend', off, { passive: false }); b.addEventListener('touchcancel', off, { passive: false });
    b.addEventListener('mousedown', on); b.addEventListener('mouseup', off); b.addEventListener('mouseleave', off);
  });
}

// ---- gamepads: buttons come from BIND.pad (default RT/X fire, A jump, B/LT slide-dash-roll, Y/LB/RB special, Menu pause) ----
function padRaw(gp: Gamepad): Raw {
  const b = (i: number) => !!gp.buttons[i]?.pressed;
  let x = gp.axes[0] || 0, y = gp.axes[1] || 0;
  const m = Math.hypot(x, y), dead = 0.2;
  if (m < dead) { x = y = 0; } else { const k = Math.min(1, (m - dead) / 0.55) / m; x *= k; y *= k; }
  if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = -1; if (b(13)) y = 1;
  const P = BIND.pad; const on = (a: Act) => (P[a] || []).some((i) => b(i as number));
  return { x, y, fire: on('fire'), jump: on('jump'), special: on('special'), move: on('move'), start: on('start') };
}

export interface Device { id: string; name: string; raw: Raw; prev: Raw; pad: Pad }
const devices = new Map<string, Device>();
function dev(id: string, name: string): Device {
  let d = devices.get(id);
  if (!d) { d = { id, name, raw: emptyRaw(), prev: emptyRaw(), pad: blankPad() }; devices.set(id, d); }
  return d;
}
export const testInput: Record<string, Partial<Raw>> = {};
export function pollInput(): Device[] {
  const list: [string, string, Raw][] = [['kbA', 'Keyboard (WASD)', KB_A()], ['kbB', 'Keyboard (arrows)', KB_B()]];
  if (touch.active) list.push(['touch', 'Touch', { x: touch.x, y: touch.y, fire: touch.fire, jump: touch.jump, special: touch.special, move: touch.move, start: touch.start }]);
  const gps = navigator.getGamepads ? ((globalThis as typeof globalThis & { TrocaderoPad?: { read(): ReturnType<Navigator['getGamepads']> } }).TrocaderoPad?.read() ?? navigator.getGamepads()) : [];
  for (const gp of gps) if (gp && gp.connected) list.push(['gp' + gp.index, 'Controller ' + (gp.index + 1), padRaw(gp)]);
  for (const id in testInput) list.push([id, id, { ...emptyRaw(), ...testInput[id] }]);
  const out: Device[] = [];
  for (const [id, name, raw] of list) {
    const d = dev(id, name);
    d.prev = d.raw; d.raw = raw;
    const p = d.pad, pr = d.prev;
    p.x = raw.x; p.y = raw.y; p.fire = raw.fire; p.jump = raw.jump; p.special = raw.special; p.move = raw.move; p.start = raw.start;
    p.fireP = raw.fire && !pr.fire; p.jumpP = raw.jump && !pr.jump; p.specialP = raw.special && !pr.special; p.moveP = raw.move && !pr.move; p.startP = raw.start && !pr.start;
    p.upP = raw.y < -0.5 && !(pr.y < -0.5); p.downP = raw.y > 0.5 && !(pr.y > 0.5);
    p.leftP = raw.x < -0.5 && !(pr.x < -0.5); p.rightP = raw.x > 0.5 && !(pr.x > 0.5);
    out.push(d);
  }
  return out;
}
export function anyDevicePressed(): Device | null {
  for (const d of devices.values()) if (d.pad.fireP || d.pad.jumpP || d.pad.startP) return d;
  return null;
}
export function rumble(id: string, strong = 0.6, ms = 120) {
  if (!id.startsWith('gp')) return;
  const gp = ((globalThis as typeof globalThis & { TrocaderoPad?: { read(): ReturnType<Navigator['getGamepads']> } }).TrocaderoPad?.read() ?? navigator.getGamepads())[+id.slice(2)] as any;
  try { gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 }); } catch { /* not supported */ }
}
