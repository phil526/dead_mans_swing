import { Atlas, loadImage, mergeAtlas } from './sprites';
import deucePng from '../assets/sprites/deuce.png';
import deuceJ from '../assets/sprites/deuce.json';
import marsPng from '../assets/sprites/mars.png';
import marsJ from '../assets/sprites/mars.json';
import foesPng from '../assets/sprites/foes.png';
import foesJ from '../assets/sprites/foes.json';
import { OPTIONAL } from './optional';

export interface AtlasX extends Atlas { muzzle: Record<string, number[]>; names?: string[] }
export const ART = {
  atlas: {} as Record<string, AtlasX>,
  img: {} as Record<string, HTMLImageElement>,
};
export async function loadAll(progress: (f: number) => void) {
  const sheets: [string, string, any][] = [['deuce', deucePng, deuceJ], ['mars', marsPng, marsJ], ['foes', foesPng, foesJ], ...OPTIONAL.sheets];
  const imgs: [string, string][] = OPTIONAL.images;
  const total = sheets.length + imgs.length; let done = 0; const tick = () => progress(++done / total);
  await Promise.all([
    ...sheets.map(async ([k, src, j]) => { ART.atlas[k] = { img: await loadImage(src), frames: j.frames, muzzle: j.muzzle || {}, names: j.names }; tick(); }),
    ...imgs.map(async ([k, src]) => { ART.img[k] = await loadImage(src); tick(); }),
  ]);
  // extra hero poses (aiming down from ledges) ride on the end of each hero's own sheet as frames 24+
  for (const [hero, extra] of [['deuce', 'aimdeuce'], ['mars', 'aimmars'], ['deuce', 'kneeldeuce'], ['mars', 'kneelmars']]) {
    const a = ART.atlas[hero], e = ART.atlas[extra]; if (!a || !e) continue;
    const n = a.frames.length; const m = mergeAtlas(a, [e]); const muzzle = { ...a.muzzle };
    for (const [k, v] of Object.entries(e.muzzle)) muzzle[String(n + Number(k))] = v;
    ART.atlas[hero] = { ...a, img: m.img, frames: m.frames, muzzle };
  }
}
