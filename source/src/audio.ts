// Synthesised sound: gunfire, ricochets, dynamite, PALAX/Harlow Heat menu chimes and a 16-bit synth soundtrack (music.ts).
import { CHIMES, SR as CHIME_SR } from './chimes';
import * as chip from './chipfx';
import { initMusic, playSong, stopSong, currentSong, setSpeed } from './music';
let ac: AudioContext | null = null; let master: GainNode; let sfxBus: GainNode; let musBus: GainNode; let noiseBuf: AudioBuffer;
export const vol = { sfx: 0.8, music: 0.5 };
const chimeBufs: Record<string, AudioBuffer> = {};
export function unlock() {
  if (!ac) {
    const C = (window.AudioContext || (window as any).webkitAudioContext); if (!C) return;
    ac = new C(); master = ac.createGain(); master.connect(ac.destination);
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 12; comp.attack.value = 0.002; comp.release.value = 0.15; master.gain.value = 0.85; comp.connect(master);
    sfxBus = ac.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(comp);
    musBus = ac.createGain(); musBus.gain.value = vol.music; musBus.connect(comp);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (const [k, fn] of Object.entries(CHIMES)) { const b = fn(); const ab = ac.createBuffer(1, b.length, CHIME_SR); ab.copyToChannel(b as Float32Array<ArrayBuffer>, 0); chimeBufs[k] = ab; }
    initMusic(ac, musBus, noiseBuf); void chip.initChip(ac);
  }
  if (ac.state === 'suspended') ac.resume();
}
['pointerdown', 'keydown', 'touchend'].forEach((ev) => addEventListener(ev, unlock, { passive: true }));
const ok = () => !!ac && ac.state === 'running';
function env(g: GainNode, t: number, a: number, peak: number, dcy: number) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy); }
function nz(t: number, dur: number, f: number, q: number, peak: number, type: BiquadFilterType = 'bandpass', bus = sfxBus, fEnd?: number) {
  const s = ac!.createBufferSource(); s.buffer = noiseBuf; const fl = ac!.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (fEnd) fl.frequency.exponentialRampToValueAtTime(fEnd, t + dur); fl.Q.value = q;
  const g = ac!.createGain(); env(g, t, 0.002, peak, dur); s.connect(fl); fl.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}
function tone(t: number, dur: number, f0: number, f1: number, peak: number, type: OscillatorType = 'sine', bus = sfxBus, a = 0.004) {
  const o = ac!.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ac!.createGain(); env(g, t, a, peak, dur); o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
let lastShot = 0;
export function pistol() { if (!ok()) return; if (chip.play(ac!, sfxBus, 'pistol', 0.6)) return; const t = ac!.currentTime; if (t - lastShot < 0.03) return; lastShot = t; nz(t, 0.09, 1800, 0.7, 0.5); nz(t, 0.18, 400, 0.8, 0.35, 'lowpass'); tone(t, 0.08, 160, 60, 0.4); }
export function rifle() { if (!ok()) return; if (chip.play(ac!, sfxBus, 'rifle', 0.7)) return; const t = ac!.currentTime; nz(t, 0.14, 1300, 0.6, 0.65); nz(t, 0.5, 300, 0.7, 0.4, 'lowpass', sfxBus, 120); tone(t, 0.12, 120, 45, 0.6); tone(t + 0.22, 0.06, 900, 700, 0.06, 'triangle'); tone(t + 0.3, 0.06, 700, 600, 0.05, 'triangle'); }
export function longshot() { if (!ok()) return; if (chip.play(ac!, sfxBus, 'longshot', 0.95)) return; const t = ac!.currentTime; rifle(); nz(t, 0.9, 900, 0.5, 0.4, 'bandpass', sfxBus, 200); tone(t, 0.6, 2400, 300, 0.12, 'sawtooth'); }
export function foeShot() { if (!ok()) return; if (chip.play(ac!, sfxBus, 'foeShot', 0.5, 1, 0.05)) return; const t = ac!.currentTime; nz(t, 0.1, 1100, 0.6, 0.28); tone(t, 0.08, 110, 50, 0.22); }
export function shotgun() { if (!ok()) return; if (chip.play(ac!, sfxBus, 'shotgun', 0.9, 1, 0.05)) return; const t = ac!.currentTime; nz(t, 0.3, 700, 0.5, 0.7); nz(t, 0.5, 200, 0.7, 0.5, 'lowpass'); tone(t, 0.18, 90, 35, 0.6); }
export function ricochet() { if (!ok()) return; if (chip.play(ac!, sfxBus, 'ricochet', 0.5, 1, 0.08)) return; const t = ac!.currentTime; tone(t, 0.25, 3200 + Math.random() * 1200, 1600, 0.08, 'sine'); }
let lastGrunt = 0;
function voice(k: string, vol: number, rate = 1, gap = 0.12) { if (!ok()) return false; const t = ac!.currentTime; if (t - lastGrunt < gap) return chip.has(k); if (!chip.has(k)) return false; lastGrunt = t; return chip.play(ac!, sfxBus, k, vol, rate, 0); }
export function hit(kind = '') { if (!ok()) return; const t = ac!.currentTime; if (chip.play(ac!, sfxBus, 'impact', 0.45, 1, 0.02)) { if (Math.random() < 0.45) voice(kind === 'brute' ? 'bruteHit' : kind === 'boss' ? 'bossHit' : 'foeHit', 0.55, kind === 'brute' ? 0.85 : 1, 0.35); if (Math.random() < 0.2) ricochet(); return; } nz(t, 0.06, 2600, 1, 0.3); tone(t, 0.06, 300, 120, 0.25, 'square'); if (Math.random() < 0.3) ricochet(); }
export function foeDie(kind = '') { if (!ok()) return; if (voice(kind === 'brute' ? 'bruteDie' : 'foeDie', 0.6, kind === 'brute' ? 0.9 : 1, 0.05)) { chip.play(ac!, sfxBus, 'impact', 0.5, 0.8, 0); return; } const t = ac!.currentTime; tone(t, 0.25, 260, 70, 0.3, 'triangle'); nz(t + 0.15, 0.25, 300, 0.6, 0.3, 'lowpass'); }
export function hurt(id: string) { if (!ok()) return; if ((id === 'deuce' || id === 'mars') && voice(id + 'Hurt', 0.65, 1, 0)) { chip.play(ac!, sfxBus, 'impact', 0.5, 0.7, 0); return; } const t = ac!.currentTime; tone(t, 0.22, 420, 150, 0.35, 'square'); nz(t, 0.12, 900, 0.8, 0.3); }
export function jump() { if (!ok()) return; const t = ac!.currentTime; nz(t, 0.08, 500, 1, 0.12, 'bandpass', sfxBus, 1200); }
export function land() { if (!ok()) return; const t = ac!.currentTime; nz(t, 0.07, 250, 0.8, 0.14, 'lowpass'); }
export function slide() { if (!ok()) return; const t = ac!.currentTime; nz(t, 0.35, 700, 0.6, 0.3, 'bandpass', sfxBus, 300); }
export function lasso() { if (!ok()) return; const t = ac!.currentTime; for (let i = 0; i < 3; i++) nz(t + i * 0.07, 0.08, 1400 + i * 300, 2, 0.14); tone(t + 0.2, 0.08, 220, 180, 0.2, 'triangle'); }
export function knife() { if (!ok()) return; const t = ac!.currentTime; nz(t, 0.18, 3500, 3, 0.18, 'bandpass', sfxBus, 6000); }
export function cards() { if (!ok()) return; const t = ac!.currentTime; for (let i = 0; i < 5; i++) nz(t + i * 0.03, 0.05, 4000, 2, 0.12); }
export function fuse() { if (!ok()) return; const t = ac!.currentTime; nz(t, 0.5, 5000, 1, 0.08, 'highpass'); }
export function boom() { if (!ok()) return; if (chip.play(ac!, sfxBus, 'boom', 1, 1, 0.05)) return; const t = ac!.currentTime; nz(t, 0.9, 400, 0.5, 0.9, 'lowpass', sfxBus, 60); tone(t, 0.5, 80, 28, 0.8); nz(t, 0.2, 2500, 0.5, 0.3); }
export function coin() { if (!ok()) return; const t = ac!.currentTime; tone(t, 0.08, 1568, 1568, 0.18, 'square'); tone(t + 0.07, 0.2, 2093, 2093, 0.16, 'square'); }
export function special() { if (!ok()) return; const t = ac!.currentTime; tone(t, 0.5, 300, 1200, 0.18, 'sawtooth'); nz(t, 0.4, 3000, 1, 0.15, 'bandpass', sfxBus, 800); chime('menuOk'); }
export function bossIntro() { if (!ok()) return; setTimeout(() => voice('bossLaugh', 0.7, 1, 0), 900); const t = ac!.currentTime; [0, 0.18, 0.36].forEach((d, i) => tone(t + d, 0.5, [196, 233, 147][i], [196, 233, 147][i], 0.22, 'sawtooth')); nz(t, 1.2, 200, 0.7, 0.3, 'lowpass'); }
export function bossDie() { if (!ok()) return; voice('bossDie', 0.8, 1, 0); boom(); setTimeout(boom, 350); setTimeout(boom, 800); }
export function fanfare() { if (!ok()) return; const t = ac!.currentTime + 0.4; [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(t + i * 0.13, i === 5 ? 0.9 : 0.16, f, f, 0.16, 'square', sfxBus, 0.01)); }
export function chime(k: 'menuMove' | 'menuOk') { if (!ok() || !chimeBufs[k]) return; const s = ac!.createBufferSource(); s.buffer = chimeBufs[k]; const g = ac!.createGain(); g.gain.value = k === 'menuOk' ? 0.72 : 0.9; /* the three-bell chime a little quieter (5 Dec) */ s.connect(g); g.connect(sfxBus); s.start(); }
export function coinIn() { if (!ok()) return; const t = ac!.currentTime; tone(t, 0.06, 988, 988, 0.2, 'square'); tone(t + 0.06, 0.25, 1319, 1319, 0.2, 'square'); }

// ---------------- music lives in music.ts (16-bit synth chip + sequencer)
let pending = '';
export function music(name: string) { if (!ac) { pending = name; return; } musBus.gain.cancelScheduledValues(ac.currentTime); musBus.gain.value = vol.music; if (currentSong() !== name) playSong(name); }
export function stopMusic() { pending = ''; stopSong(); }
export function musicTick() { if (ac && pending && ac.state === 'running') { const n = pending; pending = ''; playSong(n); } }
export function dash() { if (!ok()) return; const t = ac!.currentTime; nz(t, 0.16, 900, 0.7, 0.22, 'bandpass', sfxBus, 2600); tone(t, 0.1, 180, 320, 0.08, 'triangle'); }
export function roll() { if (!ok()) return; const t = ac!.currentTime; nz(t, 0.3, 500, 0.6, 0.2, 'bandpass', sfxBus, 250); nz(t + 0.2, 0.08, 250, 0.8, 0.14, 'lowpass'); }
export function wood(broke: boolean) { if (!ok()) return; const t = ac!.currentTime; nz(t, broke ? 0.35 : 0.08, broke ? 500 : 900, 1.2, broke ? 0.5 : 0.3); tone(t, broke ? 0.2 : 0.07, broke ? 140 : 220, 90, 0.25, 'triangle'); if (broke) nz(t + 0.05, 0.4, 2200, 0.8, 0.15); }
// test probe: peak level of the master output over the last analyser window
let an: AnalyserNode | null = null;
export function probe() {
  if (!ac) return null; if (!an) { an = ac.createAnalyser(); an.fftSize = 2048; master.connect(an); }
  const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); let pk = 0, ss = 0, bad = 0;
  for (const v of d) { if (!isFinite(v)) bad++; pk = Math.max(pk, Math.abs(v)); ss += v * v; }
  return { pk, rms: Math.sqrt(ss / d.length), bad, song: currentSong(), state: ac.state };
}
export function chipReady() { return ['pistol', 'rifle', 'foeShot', 'shotgun', 'boom', 'foeHit', 'foeDie', 'marsHurt', 'deuceHurt', 'bossDie'].filter((k) => !chip.has(k)); }
// street life
export function civHurt(kind: number) { if (!ok()) return; const k = kind === 1 ? 'foeHit' : 'marsHurt'; voice(k, 0.55, kind === 0 ? 1.12 : kind === 2 ? 1.45 : 0.92, 0); }
export function knock() { if (ok()) chip.play(ac!, sfxBus, 'knock', 0.5, 1, 0.05); }
export function glass() { if (ok()) chip.play(ac!, sfxBus, 'glass', 0.5, 1, 0.06); }
export function creak() { if (ok()) chip.play(ac!, sfxBus, 'creak', 0.25, 1, 0.3); }
export function fireWhoosh() { if (ok()) chip.play(ac!, sfxBus, 'fire', 0.5, 1, 0.1); }
// thunder far off across the desert: a low roll, quiet under the action
export function thunder() { if (!ok()) return; const t = ac!.currentTime + rnd0(0.3, 0.9); nz(t, 2.4, 220, 0.4, 0.2, 'lowpass', sfxBus, 40); nz(t + 0.3, 1.8, 120, 0.4, 0.15, 'lowpass', sfxBus, 40); }
const rnd0 = (a: number, b: number) => a + Math.random() * (b - a);
export function whistle(v: number) { if (ok()) chip.play(ac!, sfxBus, 'whistle', 0.55 * v, 1, 0.5); }
export function chuff(v: number) { if (ok()) chip.play(ac!, sfxBus, 'chuff', 0.35 * v, 1, 0.05); }
export function brake() { if (ok()) chip.play(ac!, sfxBus, 'brake', 0.3, 1, 1); }
export function rack() { if (ok()) chip.play(ac!, sfxBus, 'rack', 0.45, 1, 0.1); }
// ---------------- boss fight
export function musicSpeed(k: number) { setSpeed(k); }
// fade the soundtrack down (duel standoff) and back up
export function musicLevel(v: number, secs = 0.4) { if (!ac) return; const t = ac.currentTime; musBus.gain.cancelScheduledValues(t); musBus.gain.setValueAtTime(musBus.gain.value, t); musBus.gain.linearRampToValueAtTime(vol.music * v, t + secs); }
export function coinFlip() { if (!ok()) return; const t = ac!.currentTime; tone(t, 0.06, 2637, 2637, 0.12, 'square'); for (let i = 0; i < 6; i++) tone(t + 0.05 + i * 0.07, 0.03, 3520, 3300, 0.05, 'triangle'); }
export function coinLand() { if (!ok()) return; const t = ac!.currentTime; tone(t, 0.12, 2349, 2349, 0.12, 'square'); tone(t + 0.1, 0.3, 3136, 3136, 0.08, 'square'); }
export function blip() { if (!ok()) return; const t = ac!.currentTime; tone(t, 0.025, 1200, 1200, 0.05, 'square'); }
export function count(n: number) { if (!ok()) return; const t = ac!.currentTime; tone(t, 0.16, 520 + (3 - n) * 90, 520 + (3 - n) * 90, 0.2, 'square'); tone(t, 0.3, 260, 255, 0.12, 'triangle'); }
export function draw() { if (!ok()) return; const t = ac!.currentTime; nz(t, 0.25, 3000, 0.8, 0.3); tone(t, 0.6, 880, 880, 0.2, 'square'); tone(t, 0.6, 1320, 1320, 0.12, 'square'); }
export function tell() { if (!ok()) return; const t = ac!.currentTime; tone(t, 0.12, 2600, 4200, 0.07, 'triangle'); }
export function aimHum() { if (!ok()) return; const t = ac!.currentTime; tone(t, 0.3, 440, 460, 0.05, 'sawtooth'); }
export function bell() { if (!ok()) return; const t = ac!.currentTime; for (const [f, v] of [[523, 0.3], [1250, 0.14], [1960, 0.08], [2700, 0.05]]) tone(t, 2.2, f, f * 0.995, v, 'sine', sfxBus, 0.002); chip.play(ac!, sfxBus, 'knock', 0.4, 1.4, 0); }
export function creakBig() { if (!ok()) return; const t = ac!.currentTime; tone(t, 0.8, 90, 55, 0.3, 'sawtooth'); nz(t, 0.9, 400, 2, 0.25, 'bandpass', sfxBus, 150); }
export function splash() { if (!ok()) return; const t = ac!.currentTime; nz(t, 1.6, 900, 0.4, 0.7, 'lowpass', sfxBus, 200); nz(t, 0.8, 3000, 0.5, 0.3, 'bandpass', sfxBus, 800); tone(t, 0.4, 70, 30, 0.5); }
export function bossWhistle() { if (!ok()) return; const t = ac!.currentTime; tone(t, 0.18, 1800, 2600, 0.12, 'sine'); tone(t + 0.22, 0.3, 2600, 1700, 0.12, 'sine'); }
export function stamp() { if (!ok()) return; const t = ac!.currentTime; nz(t, 0.15, 300, 0.7, 0.6, 'lowpass'); tone(t, 0.15, 120, 50, 0.5); }
export function swoosh() { if (!ok()) return; const t = ac!.currentTime; nz(t, 0.4, 600, 1.5, 0.25, 'bandpass', sfxBus, 2400); }
