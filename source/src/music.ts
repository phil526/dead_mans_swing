// 16-bit style soundtrack, written for this game and played by a small synth "sound chip":
// brass, harmonica-like pulse lead, strings, slap bass, plucked guitar, timpani, drum kit, and an SNES-style echo.
// Songs are note strings: "E5:4" = E5 for 4 sixteenths, "r:4" a rest, "E4,G4,B4:8" a chord.

type Ev = { s: number; len: number; notes: number[] };
interface Track { inst: string; evs: Ev[]; vol: number; tr: number }
interface Song { bpm: number; len: number; tracks: Track[] }

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midi(n: string): number { const m = /^([A-G])(#|b)?(-?\d)$/.exec(n)!; return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); }
function parse(src: string): { evs: Ev[]; len: number } {
  const evs: Ev[] = []; let s = 0;
  for (const tok of src.trim().split(/\s+/)) { if (tok === '|') continue; const [n, l] = tok.split(':'); const len = +l; if (n !== 'r') evs.push({ s, len, notes: n.split(',').map(midi) }); s += len; }
  return { evs, len: s };
}
// chord symbols -> notes
const Q: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], dim: [0, 3, 6], sus: [0, 5, 7] };
function chord(sym: string, oct = 3) { const m = /^([A-G])(#|b)?(.*)$/.exec(sym)!; const root = midi(m[1] + (m[2] || '') + oct); return { root, tones: Q[m[3]].map((i) => root + i) }; }

// ---------- arrangement helpers: build backing tracks from a chord list (one chord per bar)
function bassTrack(chords: string[], style: string): Ev[] {
  const evs: Ev[] = [];
  chords.forEach((c, b) => {
    const { root, tones } = chord(c, 2); const fifth = root + 7, oct = root + 12; const s0 = b * 16;
    if (style === 'gallop') { // da-da-DUM gallop on every beat
      for (let beat = 0; beat < 4; beat++) { const n = beat % 2 ? fifth : root; evs.push({ s: s0 + beat * 4, len: 2, notes: [n] }, { s: s0 + beat * 4 + 2, len: 1, notes: [n] }, { s: s0 + beat * 4 + 3, len: 1, notes: [beat === 3 ? oct : n] }); }
    } else if (style === 'march') { evs.push({ s: s0, len: 6, notes: [root] }, { s: s0 + 6, len: 2, notes: [root] }, { s: s0 + 8, len: 6, notes: [fifth - 12] }, { s: s0 + 14, len: 2, notes: [tones[1]] }); }
    else if (style === 'ostinato') { const pat = [root, root, oct, root, root + 1, root, oct, root]; for (let i = 0; i < 8; i++) evs.push({ s: s0 + i * 2, len: 2, notes: [pat[i] - (i === 4 ? 1 : 0)] }); }
  });
  return evs;
}
function padTrack(chords: string[], oct = 4): Ev[] { return chords.map((c, b) => ({ s: b * 16, len: 16, notes: chord(c, oct).tones.slice(0, 3) })); }
function strumTrack(chords: string[]): Ev[] { // boom-chick guitar: chord on the off-beats
  const evs: Ev[] = []; chords.forEach((c, b) => { const t = chord(c, 4).tones; for (const s of [2, 6, 10, 14]) evs.push({ s: b * 16 + s, len: 2, notes: t.slice(0, 3) }); }); return evs;
}
function stabTrack(chords: string[], hits: number[]): Ev[] { const evs: Ev[] = []; chords.forEach((c, b) => { const t = chord(c, 4).tones; for (const s of hits) evs.push({ s: b * 16 + s, len: 2, notes: t.slice(0, 3) }); }); return evs; }
function tremoloTrack(chords: string[]): Ev[] { const evs: Ev[] = []; chords.forEach((c, b) => { const t = chord(c, 3).tones; for (let i = 0; i < 16; i++) evs.push({ s: b * 16 + i, len: 1, notes: [t[i % 2 ? 1 : 0] + 12, t[2] + 12] }); }); return evs; }
// drums: one char per sixteenth per lane, a pattern repeated per bar, with optional fill bars
function drumTrack(bars: number, pat: Record<string, string>, fills: Record<number, Record<string, string>> = {}, crashBars: number[] = []): Ev[] {
  const evs: Ev[] = []; const kit: Record<string, number> = { k: 1, s: 2, h: 3, o: 4, t: 5, T: 6, c: 7, x: 8 };
  for (let b = 0; b < bars; b++) {
    const p = fills[b % 1000] || pat;
    for (const [lane, str] of Object.entries(p)) for (let i = 0; i < 16; i++) { const ch = str[i]; if (ch && ch !== '.') evs.push({ s: b * 16 + i, len: 1, notes: [kit[ch] || kit[lane], ch === ch.toUpperCase() && ch !== 'T' ? 1 : 0] }); }
    if (crashBars.includes(b)) evs.push({ s: b * 16, len: 1, notes: [7, 0] });
  }
  return evs;
}

// ---------- the three songs (original compositions)
const TITLE_CH = ['Em', 'Em', 'C', 'D', 'Em', 'Em', 'C', 'B7', 'G', 'D', 'Em', 'C', 'Am', 'B7', 'Em', 'B7'];
const TITLE_MEL = `E5:6 B4:2 E5:4 F#5:4 | G5:8 F#5:4 E5:4 | E5:4 C5:4 G5:6 E5:2 | F#5:12 D5:4 |
E5:6 B4:2 E5:4 G5:4 | B5:8 A5:4 G5:4 | A5:4 G5:4 E5:4 C5:4 | B4:12 D#5:4 |
D5:6 B4:2 G5:4 D5:4 | F#5:8 A5:4 F#5:4 | G5:6 E5:2 B5:8 | A5:4 G5:4 E5:8 |
C6:6 B5:2 A5:4 E5:4 | F#5:4 A5:4 B5:4 D#5:4 | E5:16 | r:8 B4:4 D#5:4`;
const STAGE_CH = ['Am', 'Am', 'F', 'G', 'Am', 'Am', 'F', 'E', 'Dm', 'Am', 'Dm', 'E', 'F', 'G', 'Am', 'E',
  'C', 'G', 'Am', 'Em', 'F', 'C', 'Dm', 'E', 'C', 'G', 'Am', 'Em', 'F', 'G', 'E', 'E'];
const STAGE_A = `A5:3 A5:1 E5:2 A5:2 C6:4 B5:2 A5:2 | G5:4 E5:4 A5:8 | F5:3 F5:1 C5:2 F5:2 A5:4 G5:2 F5:2 | G5:6 D5:2 B4:4 D5:4 |
A5:3 A5:1 E5:2 A5:2 C6:4 D6:2 E6:2 | E6:4 D6:2 C6:2 B5:4 A5:4 | C6:4 A5:2 F5:2 A5:4 C6:4 | B5:8 G#5:4 E5:4 |
D5:2 F5:2 A5:4 D6:4 A5:4 | C6:4 B5:2 A5:2 E5:8 | F5:2 A5:2 D6:4 F6:4 E6:2 D6:2 | E6:8 B5:4 G#5:4 |
A5:4 C6:4 F6:4 E6:4 | D6:4 B5:4 G5:4 D6:4 | C6:6 B5:2 A5:4 E5:4 | G#5:4 B5:4 E6:4 G#5:4`;
const STAGE_B = `E5:8 G5:4 C6:4 | B5:8 D5:4 G5:4 | C6:6 B5:2 A5:4 E5:4 | G5:12 r:4 |
A5:8 C6:4 F5:4 | G5:8 E5:4 C5:4 | D5:4 F5:4 A5:4 D6:4 | B5:12 r:4 |
E6:6 D6:2 C6:4 G5:4 | D6:6 C6:2 B5:4 G5:4 | C6:4 E6:4 A5:8 | B5:4 G5:4 E5:8 |
F5:2 A5:2 C6:4 F6:8 | G5:2 B5:2 D6:4 G6:8 | E6:4 D6:4 B5:4 G#5:4 | E5:2 G#5:2 B5:2 D6:2 E6:8`;
const BOSS_CH = ['Dm', 'Dm', 'Bb', 'A', 'Dm', 'Dm', 'Gm', 'A', 'Bb', 'C', 'Dm', 'Dm', 'Gm', 'A', 'Bb', 'A'];
const BOSS_MEL = `D5:2 r:2 D5:2 F5:2 A5:4 G#5:2 A5:2 | D6:6 C6:2 A5:4 F5:4 | Bb5:4 A5:2 G5:2 F5:4 D5:4 | E5:2 C#5:2 E5:2 A5:2 C#6:8 |
D6:2 r:2 D6:2 C6:2 A5:4 F5:4 | G#5:2 A5:2 D6:4 F6:8 | G5:4 Bb5:4 D6:4 G6:4 | F6:4 E6:4 C#6:4 A5:4 |
F6:6 D6:2 Bb5:8 | G6:6 E6:2 C6:8 | A6:4 F6:4 D6:4 A5:4 | r:4 D6:2 E6:2 F6:4 A6:4 |
Bb6:4 A6:4 G6:4 D6:4 | C#6:4 E6:4 A6:8 | Bb6:2 A6:2 G6:2 F6:2 D6:4 Bb5:4 | A5:2 C#6:2 E6:2 G6:2 A6:4 r:4`;

function mk(inst: string, evs: Ev[], vol: number, tr = 0): Track { return { inst, evs, vol, tr }; }
function shift(evs: Ev[], by: number): Ev[] { return evs.map((e) => ({ ...e, s: e.s + by })); }
// the Golden Spur's piano: a jaunty honky-tonk rag (stride left hand, a bright right hand)
const SALOON_CH = ['C', 'C', 'A7', 'A7', 'D7', 'G7', 'C', 'G7', 'C', 'C7', 'F', 'F#dim', 'C', 'A7', 'D7', 'G7'];
const SALOON_MEL = `E5:2 G5:2 C6:3 A5:1 G5:2 E5:2 C5:4 | D5:2 E5:2 G5:4 E5:2 C5:2 r:4 | C#5:2 E5:2 A5:3 G5:1 E5:2 C#5:2 A4:4 | G4:2 A4:2 C#5:2 E5:2 G5:8 |
  F#5:2 A5:2 D6:3 C6:1 A5:2 F#5:2 D5:4 | G5:3 F5:1 D5:2 B4:2 G4:4 B4:4 | C5:2 E5:2 G5:2 C6:2 B5:2 A5:2 G5:2 E5:2 | D5:4 F5:4 B4:4 G4:4 |
  E5:2 G5:2 C6:3 A5:1 G5:2 E5:2 C5:4 | Bb4:2 C5:2 E5:2 G5:2 Bb5:8 | A5:3 G5:1 F5:2 C5:2 A4:4 F5:4 | F#5:2 A5:2 C6:4 A5:2 F#5:2 r:4 |
  G5:2 E5:2 C5:2 E5:2 G5:3 A5:1 G5:4 | A5:2 C#6:2 E6:2 C#6:2 A5:8 | D6:3 C6:1 A5:2 F#5:2 D5:4 C6:4 | B5:2 G5:2 F5:2 D5:2 B4:4 G4:4 |`;
function strideTrack(chords: string[]): Ev[] { // oom-pah: a low root (then fifth) on 1 and 3, the chord on 2 and 4
  const evs: Ev[] = []; chords.forEach((c, b) => { const { root, tones } = chord(c, 2); const t3 = tones.slice(1).map((n) => n + 12); for (const [s, lo] of [[0, true], [4, false], [8, true], [12, false]] as [number, boolean][]) evs.push({ s: b * 16 + s, len: 3, notes: lo ? [s === 0 ? root : root + 7] : [tones[0] + 12, ...t3] }); }); return evs;
}
const SONGS: Record<string, () => Song> = {
  title: () => {
    const mel = parse(TITLE_MEL).evs; const n = TITLE_CH.length;
    return { bpm: 108, len: n * 16, tracks: [
      mk('harp', mel, 0.5), mk('brass', mel.filter((e) => e.s >= 8 * 16), 0.28, -12),
      mk('strings', padTrack(TITLE_CH), 0.16), mk('pluck', strumTrack(TITLE_CH), 0.1), mk('bass', bassTrack(TITLE_CH, 'march'), 0.42),
      mk('drums', drumTrack(n, { k: 'k.......k.......', s: '....S.......S...', h: 'h.h.h.h.h.h.h.h.' }, { 7: { k: 'k.......k.......', T: '........t.t.TTTT' }, 15: { k: 'k.......k.......', T: '....t.t.TTttTTTT' } }, [0, 8]), 0.5),
    ] };
  },
  stage: () => {
    const a = parse(STAGE_A).evs, b = shift(parse(STAGE_B).evs, 16 * 16); const n = STAGE_CH.length;
    return { bpm: 150, len: n * 16, tracks: [
      mk('harp', a, 0.48), mk('harp', b, 0.2, 12), mk('brass', b, 0.36), mk('brass', a.filter((e) => e.len >= 4), 0.14, -12),
      mk('bass', bassTrack(STAGE_CH, 'gallop'), 0.4), mk('pluck', strumTrack(STAGE_CH), 0.09), mk('strings', padTrack(STAGE_CH), 0.11),
      mk('brass', stabTrack(STAGE_CH, [0, 6]), 0.13),
      mk('drums', drumTrack(n, { k: 'k.....k.k.......', s: '....S.......S..s', h: 'h.h.h.h.h.h.h.h.' }, { 15: { k: 'k.....k.k.......', T: '........ttTTttTT' }, 31: { k: 'k.....k.k.......', s: '....S...SSSSSSSS' } }, [0, 16]), 0.55),
    ] };
  },
  saloon: () => {
    const mel = parse(SALOON_MEL).evs; const n = SALOON_CH.length;
    return { bpm: 132, len: n * 16, tracks: [
      mk('piano', mel, 0.5), mk('piano', mel.filter((e) => e.len >= 3), 0.16, -12), mk('piano', strideTrack(SALOON_CH), 0.3),
      mk('drums', drumTrack(n, { k: 'k.......k.......', s: '....s.......s...', h: '..h...h...h...h.' }), 0.22),
    ] };
  },
  boss: () => {
    const mel = parse(BOSS_MEL).evs; const n = BOSS_CH.length;
    return { bpm: 166, len: n * 16, tracks: [
      mk('lead', mel, 0.34, -12), mk('brass', mel.filter((e) => e.len >= 4), 0.2, -24),
      mk('bass', bassTrack(BOSS_CH, 'ostinato'), 0.42), mk('tremolo', tremoloTrack(BOSS_CH), 0.07),
      mk('brass', stabTrack(BOSS_CH, [0, 3, 10]), 0.17), mk('timp', BOSS_CH.map((c, b) => ({ s: b * 16, len: 4, notes: [chord(c, 2).root] })), 0.5),
      mk('drums', drumTrack(n, { k: 'k.k...k.k.k...k.', s: '....S.......S...', h: 'hhhhhhhhhhhhhhhh' }, { 3: { k: 'k.k...k.k.......', T: '........ttTTttTT' }, 7: { k: 'k.k...k.k.......', s: '....S...SSSSSSSS' }, 15: { k: 'k.k...k.........', T: '....ttttTTTTTTTT' } }, [0, 8]), 0.55),
    ] };
  },
};

// ---------- the sound chip
let ac: AudioContext; let out: GainNode; let noise: AudioBuffer; let pulse25: PeriodicWave; let pulse12: PeriodicWave;
export function initMusic(ctx: AudioContext, dest: AudioNode, noiseBuf: AudioBuffer) {
  ac = ctx; noise = noiseBuf;
  // SNES-ish output: a soft low-pass (the chip's gaussian filter) and a feedback echo
  out = ac.createGain(); out.gain.value = 0.9;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000;
  const dry = ac.createGain(); dry.gain.value = 1;
  const echo = ac.createDelay(1); echo.delayTime.value = 0.23; const fb = ac.createGain(); fb.gain.value = 0.32;
  const efl = ac.createBiquadFilter(); efl.type = 'lowpass'; efl.frequency.value = 2600; const wet = ac.createGain(); wet.gain.value = 0.32;
  out.connect(lp); lp.connect(dry); dry.connect(dest);
  lp.connect(echo); echo.connect(efl); efl.connect(fb); fb.connect(echo); efl.connect(wet); wet.connect(dest);
  const pw = (duty: number) => { const N = 48; const re = new Float32Array(N), im = new Float32Array(N); for (let k = 1; k < N; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty) * 1; return ac.createPeriodicWave(re, im); };
  pulse25 = pw(0.25); pulse12 = pw(0.125);
}
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
function adsr(g: AudioParam, t: number, a: number, d: number, s: number, rel: number, end: number, peak: number) {
  g.setValueAtTime(0.0001, t); g.linearRampToValueAtTime(peak, t + a); g.setTargetAtTime(peak * s, t + a, d);
  g.setValueAtTime(peak * s, end); g.setTargetAtTime(0.0001, end, rel);
}
function osc(type: OscillatorType | PeriodicWave, f: number, t: number, stop: number, detune = 0) {
  const o = ac.createOscillator(); if (typeof type === 'string') o.type = type as OscillatorType; else o.setPeriodicWave(type);
  o.frequency.setValueAtTime(f, t); o.detune.value = detune; o.start(t); o.stop(stop); return o;
}
function vib(o: OscillatorNode, t: number, depth: number, delay: number, stop: number) {
  const l = ac.createOscillator(); l.frequency.value = 5.6; const lg = ac.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(depth, t + delay + 0.15);
  l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(stop);
}
function play(inst: string, notes: number[], t: number, dur: number, vol: number) {
  const end = t + dur;
  if (inst === 'drums') return drum(notes[0], notes[1], t, vol);
  const g = ac.createGain(); g.connect(out);
  if (inst === 'harp') { // harmonica / whistle style pulse lead with delayed vibrato
    for (const n of notes) { const o = osc(pulse25, hz(n), t, end + 0.3); vib(o, t, 18, Math.min(0.2, dur * 0.4), end + 0.3); o.connect(g); }
    adsr(g.gain, t, 0.02, 0.15, 0.75, 0.06, end - 0.02, vol * 0.5); return;
  }
  if (inst === 'lead') { // gritty saw lead for the boss
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(5200, t); f.frequency.setTargetAtTime(1800, t, 0.12); f.connect(g);
    for (const n of notes) { const o = osc('sawtooth', hz(n), t, end + 0.3, -6); const o2 = osc(pulse12, hz(n), t, end + 0.3, 7); vib(o, t, 14, 0.15, end + 0.3); o.connect(f); o2.connect(f); }
    adsr(g.gain, t, 0.01, 0.2, 0.7, 0.05, end - 0.02, vol * 0.4); return;
  }
  if (inst === 'brass') { // two detuned saws through a filter that blooms open
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.5; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(3200, t + 0.06); f.frequency.setTargetAtTime(1500, t + 0.06, 0.2); f.connect(g);
    for (const n of notes) { osc('sawtooth', hz(n), t, end + 0.3, -9).connect(f); osc('sawtooth', hz(n), t, end + 0.3, 9).connect(f); }
    adsr(g.gain, t, 0.03, 0.2, 0.7, 0.08, end - 0.02, vol * 0.32 / Math.sqrt(notes.length)); return;
  }
  if (inst === 'strings' || inst === 'tremolo') {
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = inst === 'tremolo' ? 3000 : 2200; f.connect(g);
    for (const n of notes) for (const d of [-12, 0, 11]) osc('sawtooth', hz(n), t, end + 0.6, d).connect(f);
    if (inst === 'tremolo') adsr(g.gain, t, 0.005, 0.05, 0.5, 0.03, end, vol * 0.25);
    else adsr(g.gain, t, 0.35, 0.5, 0.8, 0.25, end - 0.05, vol * 0.18 / notes.length); return;
  }
  if (inst === 'piano') { // honky-tonk upright: two strings a little out of tune with each other, a bright hammer and a quick decay
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(5200, t); f.frequency.setTargetAtTime(1400, t, 0.25); f.connect(g);
    for (const n of notes) { osc('triangle', hz(n), t, end + 0.5, -11).connect(f); osc(pulse25, hz(n), t, end + 0.5, 12).connect(f); osc('sine', hz(n) * 2, t, t + 0.08).connect(f); }
    const pk = vol * 0.42 / Math.sqrt(notes.length); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + 0.004); g.gain.setTargetAtTime(pk * 0.35, t + 0.004, 0.18); g.gain.setValueAtTime(pk * 0.3, end); g.gain.setTargetAtTime(0.0001, end, 0.08); return;
  }
  if (inst === 'pluck') { // nylon-ish guitar
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(4000, t); f.frequency.setTargetAtTime(600, t, 0.05); f.connect(g);
    notes.forEach((n, i) => osc('sawtooth', hz(n), t + i * 0.012, end + 0.2).connect(f));
    adsr(g.gain, t, 0.003, 0.08, 0.3, 0.05, end, vol * 0.35); return;
  }
  if (inst === 'bass') { // slap bass: square + triangle with a filter pop
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 3; f.frequency.setValueAtTime(1800, t); f.frequency.setTargetAtTime(350, t, 0.04); f.connect(g);
    for (const n of notes) { osc('square', hz(n), t, end + 0.2).connect(f); osc('triangle', hz(n), t, end + 0.2).connect(f); }
    adsr(g.gain, t, 0.004, 0.1, 0.55, 0.04, end - 0.01, vol * 0.5); return;
  }
  if (inst === 'timp') { const o = osc('sine', hz(notes[0]) * 1.5, t, t + 1.2); o.frequency.exponentialRampToValueAtTime(hz(notes[0]), t + 0.15); o.connect(g); adsr(g.gain, t, 0.005, 0.25, 0.3, 0.3, t + 0.4, vol * 0.9); nz(t, 0.08, 300, 1, vol * 0.3); }
}
function nz(t: number, dur: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'bandpass') {
  const s = ac.createBufferSource(); s.buffer = noise; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function drum(k: number, accent: number, t: number, vol: number) {
  const v = vol * (accent ? 1.25 : 1);
  if (k === 1) { const o = osc('sine', 150, t, t + 0.3); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); const g = ac.createGain(); g.gain.setValueAtTime(v * 0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.connect(g); g.connect(out); }
  if (k === 2) { nz(t, 0.16, 1800, 0.7, v * 0.5); const o = osc('triangle', 220, t, t + 0.1); o.frequency.exponentialRampToValueAtTime(140, t + 0.08); const g = ac.createGain(); g.gain.setValueAtTime(v * 0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); o.connect(g); g.connect(out); }
  if (k === 3) nz(t, 0.04, 8000, 1, v * 0.13, 'highpass');
  if (k === 4) nz(t, 0.22, 7000, 1, v * 0.13, 'highpass');
  if (k === 5 || k === 6) { const f0 = k === 5 ? 200 : 130; const o = osc('sine', f0, t, t + 0.3); o.frequency.exponentialRampToValueAtTime(f0 * 0.55, t + 0.2); const g = ac.createGain(); g.gain.setValueAtTime(v * 0.6, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.connect(g); g.connect(out); }
  if (k === 7) nz(t, 1.3, 6000, 0.5, v * 0.2, 'highpass');
}

// ---------- sequencer
let song: Song | null = null; let songName = ''; let speed = 1; let step = 0; let nextT = 0; let timer = 0;
let byStep: Map<number, { tr: Track; e: Ev }[]> = new Map();
function sched() {
  if (!song || !ac) return;
  const S = 60 / (song.bpm * speed) / 4;
  while (nextT < ac.currentTime + 0.2) {
    const pos = step % song.len;
    for (const { tr, e } of byStep.get(pos) || []) play(tr.inst, tr.inst === 'drums' ? e.notes : e.notes.map((n) => n + tr.tr), nextT, e.len * S, tr.vol);
    step++; nextT += S;
  }
}
export function playSong(name: string) {
  if (!ac || songName === name) return; songName = name; speed = 1;
  const mk = SONGS[name]; song = mk ? mk() : null; byStep = new Map();
  if (song) for (const tr of song.tracks) if (tr.vol) for (const e of tr.evs) { const k = e.s % song.len; if (!byStep.has(k)) byStep.set(k, []); byStep.get(k)!.push({ tr, e }); } step = 0; nextT = ac.currentTime + 0.08;
  if (!timer) timer = window.setInterval(sched, 50);
}
export function setSpeed(k: number) { speed = k; }
export function stopSong() { songName = ''; song = null; }
export function currentSong() { return songName; }
export const SONG_NAMES = Object.keys(SONGS);
