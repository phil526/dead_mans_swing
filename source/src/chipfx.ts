// 16-bit style sound effects. Each sound is synthesised once into an offline buffer at a low sample rate,
// quantised to a few bits and stretched back up with a sample-and-hold, the way SNES-era games played crunchy
// low-rate samples. Voices (grunts, death cries) come in as 8-bit PCM from voices.ts and get the same treatment.
import { VOICES, VOICE_RATE } from './voices';

type Gen = (c: OfflineAudioContext, out: AudioNode, nb: AudioBuffer) => void;
const bufs: Record<string, AudioBuffer[]> = {};
let ready = false;

function crunch(ac: BaseAudioContext, src: Float32Array, rate: number, bits: number, gain = 1): AudioBuffer {
  const R = ac.sampleRate; const n = Math.ceil(src.length * R / rate); const b = ac.createBuffer(1, n, R); const d = b.getChannelData(0);
  const q = Math.pow(2, bits - 1);
  for (let i = 0; i < n; i++) { const v = Math.max(-1, Math.min(1, src[Math.floor(i * rate / R)] * gain)); d[i] = Math.round(v * q) / q; }
  return b;
}
async function bake(ac: BaseAudioContext, dur: number, rate: number, bits: number, gen: Gen, gain = 1) {
  const c = new OfflineAudioContext(1, Math.ceil(dur * rate), rate);
  const nb = c.createBuffer(1, rate, rate); const nd = nb.getChannelData(0); let s = 12345;
  for (let i = 0; i < nd.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; nd[i] = (s / 0x3fffffff) - 1; }
  gen(c, c.destination, nb);
  const r = await c.startRendering();
  return crunch(ac, r.getChannelData(0), rate, bits, gain);
}
// ---- little synth helpers for the offline contexts
function nz(c: BaseAudioContext, out: AudioNode, nb: AudioBuffer, t: number, dur: number, f0: number, f1: number, q: number, peak: number, type: BiquadFilterType = 'lowpass') {
  const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + dur + 0.01);
}
function sq(c: BaseAudioContext, out: AudioNode, t: number, dur: number, f0: number, f1: number, peak: number, type: OscillatorType = 'square') {
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.01);
}
// ---- the gun set, rendered clean at full rate (not crunched) so they sound like real black-powder guns:
// a sharp muzzle crack, a lowpassed blast, a chest thump, a slap echo off the false fronts and a long outdoor tail
interface GunP { body: number; bodyF: number; thumpF: number; thump: number; tail: number; wet: number; echo: number; drive: number; mech?: number[] }
function gunShot(c: BaseAudioContext, o: AudioNode, nb: AudioBuffer, P: GunP, v = 0) {
  const ws = c.createWaveShaper(); const cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; cv[i] = Math.tanh(P.drive * x) / Math.tanh(P.drive); } ws.curve = cv; ws.connect(o);
  const dry = c.createGain(); dry.gain.value = 0.72; dry.connect(ws);
  // outdoor tail: a decaying, darkening noise impulse
  const n = Math.ceil(P.tail * c.sampleRate); const ir = c.createBuffer(1, n, c.sampleRate); const d = ir.getChannelData(0); let lp = 0, sd = 777 + v * 31;
  for (let i = 0; i < n; i++) { sd = (sd * 1103515245 + 12345) & 0x7fffffff; const w = sd / 0x3fffffff - 1; const k = i / n; lp += (w - lp) * (0.5 - 0.42 * k); d[i] = lp * Math.pow(1 - k, 2.4) * (i < c.sampleRate * 0.012 ? 0.2 : 1); }
  const conv = c.createConvolver(); conv.normalize = true; conv.buffer = ir; const wet = c.createGain(); wet.gain.value = P.wet; dry.connect(conv); conv.connect(wet); wet.connect(o);
  nz(c, dry, nb, 0, 0.014, 11000, 5000, 0.5, 1.0, 'highpass'); // the crack
  nz(c, dry, nb, 0, P.body, P.bodyF * (1 - v * 0.06), 380, 0.55, 1.0, 'lowpass'); // the blast
  sq(c, dry, 0, P.thump, P.thumpF * (1 - v * 0.05), 38, 0.9, 'sine'); // the thump
  nz(c, dry, nb, P.echo, P.body * 1.6, P.bodyF * 0.35, 220, 0.6, 0.3, 'lowpass'); // slap back off the buildings
  nz(c, dry, nb, P.echo * 2.1, P.body * 2, P.bodyF * 0.22, 180, 0.6, 0.12, 'lowpass');
  for (const t of P.mech || []) { nz(c, dry, nb, t, 0.025, 4200, 2600, 3, 0.35, 'bandpass'); sq(c, dry, t, 0.02, 1900, 1300, 0.12, 'triangle'); } // lever / pump clack
}
const GUN_RATE = 44100, GUN_BITS = 16;
const GUNS: Record<string, [number, number, number, Gen][]> = {
  pistol: [0, 1, 2].map((v) => [0.95, GUN_RATE, GUN_BITS, (c, o, nb) => gunShot(c, o, nb, { body: 0.13, bodyF: 5200, thumpF: 150, thump: 0.09, tail: 0.85, wet: 0.5, echo: 0.15, drive: 2.6 }, v)] as [number, number, number, Gen]),
  foeShot: [0, 1].map((v) => [0.85, GUN_RATE, GUN_BITS, (c, o, nb) => gunShot(c, o, nb, { body: 0.12, bodyF: 3600, thumpF: 120, thump: 0.08, tail: 0.75, wet: 0.55, echo: 0.17, drive: 2.2 }, v + 1)] as [number, number, number, Gen]),
  rifle: [0, 1].map((v) => [1.3, GUN_RATE, GUN_BITS, (c, o, nb) => gunShot(c, o, nb, { body: 0.2, bodyF: 6500, thumpF: 120, thump: 0.13, tail: 1.15, wet: 0.5, echo: 0.2, drive: 3, mech: [0.36, 0.47] }, v)] as [number, number, number, Gen]),
  longshot: [[1.9, GUN_RATE, GUN_BITS, (c, o, nb) => { gunShot(c, o, nb, { body: 0.3, bodyF: 7500, thumpF: 100, thump: 0.2, tail: 1.6, wet: 0.6, echo: 0.24, drive: 3.4, mech: [0.5, 0.62] }); sq(c, o, 0, 0.5, 2600, 320, 0.05, 'sawtooth'); }]],
  shotgun: [[1.4, GUN_RATE, GUN_BITS, (c, o, nb) => gunShot(c, o, nb, { body: 0.28, bodyF: 3400, thumpF: 85, thump: 0.2, tail: 1.2, wet: 0.5, echo: 0.19, drive: 3.4 })]],
  ricochet: [0, 1, 2].map((v) => [0.4, 16000, 5, (c, o) => { sq(c, o, 0, 0.32, 3400 + v * 500, 1300 + v * 200, 0.22, 'triangle'); sq(c, o, 0.02, 0.22, 2600 + v * 300, 1900, 0.08); }] as [number, number, number, Gen]),
  impact: [0, 1].map((v) => [0.12, 11025, 5, (c, o, nb) => { nz(c, o, nb, 0, 0.06, 3600 - v * 600, 900, 1, 0.6, 'bandpass'); sq(c, o, 0, 0.06, 260, 90, 0.5); }] as [number, number, number, Gen]),
  boom: [[1.4, 11025, 6, (c, o, nb) => {
    nz(c, o, nb, 0, 1.2, 2400, 60, 0.5, 1.0); sq(c, o, 0, 0.6, 110, 24, 0.9, 'triangle'); sq(c, o, 0, 0.25, 160, 30, 0.5);
    nz(c, o, nb, 0, 0.18, 6000, 2000, 0.5, 0.5, 'highpass');
  }]],
};
// ---- street sounds: glass, wood knocks, door creak, fire, and the train (whistle, chuff, brakes)
function sine(c: BaseAudioContext, out: AudioNode, t: number, dur: number, f0: number, f1: number, peak: number, att = 0.01, type: OscillatorType = 'sine') {
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f1, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.setValueAtTime(peak, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.01);
}
const EXTRA: Record<string, [number, number, number, Gen][]> = {
  glass: [0, 1].map((v) => [0.6, 22050, 6, (c, o, nb) => {
    nz(c, o, nb, 0, 0.12, 9000, 4000, 0.6, 0.8, 'highpass');
    for (let i = 0; i < 7; i++) sq(c, o, 0.02 + i * 0.045 + v * 0.01 * i, 0.12, 2600 + ((i * 1777 + v * 911) % 3200), 2400 + ((i * 977) % 2600), 0.18, 'triangle');
  }] as [number, number, number, Gen]),
  knock: [0, 1].map((v) => [0.15, 11025, 5, (c, o, nb) => { sq(c, o, 0, 0.08, 520 + v * 90, 300, 0.6, 'triangle'); nz(c, o, nb, 0, 0.05, 2400, 900, 1.2, 0.4, 'bandpass'); }] as [number, number, number, Gen]),
  creak: [[0.45, 11025, 5, (c, o) => { sine(c, o, 0, 0.4, 340, 260, 0.25, 0.04, 'sawtooth'); sine(c, o, 0.02, 0.36, 520, 380, 0.12, 0.04, 'square'); }]],
  fire: [[0.9, 11025, 6, (c, o, nb) => { nz(c, o, nb, 0, 0.8, 300, 2400, 0.6, 0.7, 'lowpass'); sq(c, o, 0, 0.3, 90, 50, 0.4, 'triangle'); }]],
  rack: [[0.32, 16000, 5, (c, o, nb) => { nz(c, o, nb, 0, 0.03, 5000, 3000, 2, 0.6, 'bandpass'); sq(c, o, 0, 0.03, 1800, 1200, 0.25); nz(c, o, nb, 0.13, 0.04, 4200, 2600, 2, 0.7, 'bandpass'); sq(c, o, 0.13, 0.04, 1500, 900, 0.3); }]],
  whistle: [[1.7, 16000, 6, (c, o, nb) => {
    for (const [f, a] of [[466, 0.22], [587, 0.2], [698, 0.18], [880, 0.08]]) { sine(c, o, 0, 0.55, f * 0.94, f, a, 0.06, 'triangle'); sine(c, o, 0.68, 0.95, f * 0.96, f * 0.985, a, 0.06, 'triangle'); }
    nz(c, o, nb, 0, 0.55, 2400, 2000, 2, 0.25, 'bandpass'); nz(c, o, nb, 0.68, 0.95, 2400, 1800, 2, 0.25, 'bandpass');
  }]],
  chuff: [0, 1].map((v) => [0.3, 11025, 5, (c, o, nb) => { nz(c, o, nb, 0, 0.25, 1600 - v * 300, 400, 0.7, 0.9, 'lowpass'); sq(c, o, 0, 0.08, 120, 60, 0.3, 'triangle'); }] as [number, number, number, Gen]),
  brake: [[1.6, 16000, 6, (c, o, nb) => { sine(c, o, 0, 1.5, 2900, 2300, 0.18, 0.1, 'square'); sine(c, o, 0.1, 1.3, 3500, 3100, 0.08, 0.1, 'square'); nz(c, o, nb, 0, 1.5, 5000, 3000, 2, 0.2, 'bandpass'); }]],
};
Object.assign(GUNS, EXTRA);
export async function initChip(ac: AudioContext) {
  const jobs: Promise<void>[] = [];
  for (const [k, list] of Object.entries(GUNS)) {
    bufs[k] = [];
    list.forEach(([dur, rate, bits, gen], i) => jobs.push(bake(ac, dur, rate, bits, gen, 0.9).then((b) => { bufs[k][i] = b; })));
  }
  for (const [k, list] of Object.entries(VOICES)) {
    bufs[k] = list.map((b64) => {
      const bin = atob(b64); const f = new Float32Array(bin.length);
      for (let i = 0; i < bin.length; i++) f[i] = (bin.charCodeAt(i) - 128) / 128;
      return crunch(ac, f, VOICE_RATE, 8);
    });
  }
  await Promise.all(jobs); ready = true;
}
const last: Record<string, number> = {};
export function has(k: string) { return ready && !!bufs[k] && bufs[k].length > 0; }
export function play(ac: AudioContext, dest: AudioNode, k: string, vol = 1, rate = 1, minGap = 0.03) {
  if (!has(k)) return false;
  const t = ac.currentTime; if (t - (last[k] || 0) < minGap) return true; last[k] = t;
  const list = bufs[k]; const s = ac.createBufferSource(); s.buffer = list[Math.floor(Math.random() * list.length)];
  s.playbackRate.value = rate * (1 + (Math.random() - 0.5) * 0.06);
  const g = ac.createGain(); g.gain.value = vol; s.connect(g); g.connect(dest); s.start(); return true;
}
