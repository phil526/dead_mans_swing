// Stages 2 and 3. Same format as stage 1 in level.ts: buildings from the stage's atlas, each listing its walkable tops
// (one-way platforms), ladders, lasso hooks, doors and windows as fractions of its own frame (0..1 from the frame's top-left).
// Every route runs forward: ladders and the way on are always ahead of where you come in.
import type { BDef, Spawn, StageDef } from './level';

// ---------------------------------------------------------------- STAGE 2: Blackpowder Ridge (the Ashford Sisters)
const BUILD2: Record<string, BDef> = {
  assay: { frame: 0, scale: 1, plats: [[0.06, 0.94, 0.11], [0.02, 0.98, 0.5]], ladders: [[0.985, 0.5]], doors: [0.73], windows: [[0.2, 0.33], [0.82, 0.33]] },
  rest: { frame: 1, scale: 1, plats: [[0.03, 0.97, 0.58]], ladders: [[0.015, 0.58]], hooks: [[0.5, 0.06]], doors: [0.5], windows: [[0.17, 0.43], [0.83, 0.43]] },
  powder: { frame: 2, scale: 1, plats: [[0.02, 0.98, 0.45]], ladders: [[0.985, 0.45]], doors: [0.5], windows: [[0.25, 0.72], [0.75, 0.72]] },
  headframe: { frame: 3, scale: 1, plats: [[0.09, 0.96, 0.49]], ladders: [[0.19, 0.49, 1]], hooks: [[0.5, 0.06]] },
  tipple: { frame: 4, scale: 1, plats: [[0.03, 0.98, 0.48], [0.05, 0.6, 0.12]], ladders: [[0.97, 0.48]], windows: [[0.22, 0.2]] },
  smithy: { frame: 5, scale: 1, plats: [], doors: [0.5] },
  magazine: { frame: 6, scale: 1, plats: [[0.04, 0.96, 0.06]], doors: [0.5], windows: [[0.2, 0.3], [0.8, 0.3]] },
  mine: { frame: 7, scale: 1, plats: [[0.18, 0.84, 0.1]], doors: [0.5] },
};
const STREET2: [string, number][] = [
  ['assay', 260], ['rest', 800], ['powder', 1400], ['smithy', 1960], ['headframe', 2560], ['rest', 3000], ['assay', 3560], ['powder', 4050],
  ['tipple', 4560], ['magazine', 5150], ['headframe', 5560], ['mine', 5870],
];
const WAVES2: [number, Spawn[], boolean?][] = [
  [0, [['bomb', 'R', 0, 1.4], ['rifle', 'R', 0, 3.0]]],
  [300, [['rifle', 'win', 800 + 0.17, 0.4], ['knife', 'R', 0, 1.2], ['rifle', 'door', 800, 2.2]]],
  [700, [['bomb', 'roof', 1400, 0.4], ['knife', 'L', 0, 1.6], ['brute', 'R', 0, 2.4]]],
  [1100, [['rifle', 'win', 1400 + 0.25, 0.2], ['rifle', 'win', 1400 + 0.75, 0.9], ['bomb', 'door', 1400, 1.8], ['knife', 'R', 0, 2.6], ['bounty:dusty', 'R', 0, 3.6]], true],
  [1600, [['gatling', 'R', 0, 0.6], ['rifle', 'door', 1960, 1.6], ['lasso', 'R', 0, 2.6]]],
  [2100, [['sniper', 'roof', 2560, 0.5], ['knife', 'R', 0, 1.2], ['bomb', 'R', 0, 2.0], ['rifle', 'L', 0, 2.8]]],
  [2500, [['rifle', 'win', 3000 + 0.17, 0.3], ['rifle', 'win', 3000 + 0.83, 1.1], ['shield', 'R', 0, 1.8], ['bounty:pete', 'door', 3000, 2.8], ['bomb', 'roof', 3000, 3.6]], true],
  [3050, [['rider', 'R', 0, 0.5], ['rifle', 'roof', 3560, 1.3], ['knife', 'R', 0, 2.1], ['lasso', 'L', 0, 2.6]]],
  [3500, [['bomb', 'roof', 4050, 0.3], ['rifle', 'win', 4050 + 0.25, 0.8], ['brute', 'R', 0, 1.6], ['knife', 'R', 0, 2.4], ['bounty:lou', 'R', 0, 3.4]], true],
  [4000, [['sniper', 'roof', 4560, 0.4], ['gatling', 'R', 0, 1.2], ['bomb', 'R', 0, 2.2], ['knife', 'L', 0, 2.8]]],
  [4450, [['rifle', 'win', 4560 + 0.22, 0.3], ['shield', 'R', 0, 1], ['rider', 'R', 0, 1.8], ['bomb', 'roof', 4560, 2.4], ['knife', 'R', 0, 3.2], ['brute', 'R', 0, 3.8]]],
];
const COVER2: [number, 'barrel' | 'crate'][] = [
  [600, 'crate'], [1250, 'barrel'], [1880, 'crate'], [2420, 'barrel'], [2900, 'crate'], [3440, 'barrel'], [3950, 'crate'], [4460, 'barrel'], [5000, 'crate'],
];
export const STAGE2: StageDef = {
  n: 2, name: 'STAGE 2', sub: 'BLACKPOWDER RIDGE', atlas: 'town2', sky: 'sky2', build: BUILD2, street: STREET2, end: 6230, bossX: 5260,
  waves: WAVES2, cover: COVER2, hooks: [700, 2280, 3880, 4980], ground: ['#c8823e', '#9a5630', '#4e2618'], far: '#7a3a2a', night: 0,
  boss: 'sisters', bossName: 'THE ASHFORD SISTERS', freed: 'BLACKPOWDER RIDGE IS FREE', lost: 'THE ASHFORD SISTERS BLEW THE RIDGE SKY HIGH',
  kegs: [700, 1500, 1680, 2420, 3300, 4120, 4300, 4950], music: 'stage',
};

// ---------------------------------------------------------------- STAGE 3: Mission del Rosario (Senora Calavera), at night
const BUILD3: Record<string, BDef> = {
  adobe: { frame: 0, scale: 1.25, plats: [[0.04, 0.96, 0.2]], ladders: [[0.975, 0.2]], doors: [0.4], windows: [[0.74, 0.55]] },
  cantina: { frame: 1, scale: 1.15, plats: [[0.03, 0.97, 0.06], [0.08, 0.92, 0.47]], ladders: [[0.025, 0.47]], doors: [0.5], windows: [[0.2, 0.33], [0.8, 0.33], [0.2, 0.78], [0.8, 0.78]] },
  market: { frame: 2, scale: 1.2, plats: [[0.02, 0.98, 0.08]], ladders: [[0.985, 0.08]] },
  stable: { frame: 3, scale: 1.25, plats: [[0.03, 0.97, 0.13]], ladders: [[0.9, 0.13, 1]], doors: [0.5] },
  chapel: { frame: 4, scale: 1, plats: [], doors: [0.52] },
  tower: { frame: 5, scale: 1, plats: [[0.1, 0.9, 0.36]], ladders: [[0.2, 0.36, 1]], hooks: [[0.5, 0.06]], windows: [[0.6, 0.72]] },
  gate: { frame: 6, scale: 1.1, plats: [], doors: [0.5] },
  church: { frame: 7, scale: 1.1, plats: [[0.12, 0.88, 0.6]], ladders: [[0.03, 0.6]], doors: [0.5], windows: [[0.44, 0.44], [0.82, 0.3]] },
};
const STREET3: [string, number][] = [
  ['adobe', 260], ['cantina', 800], ['market', 1380], ['stable', 1950], ['chapel', 2550], ['tower', 3000], ['adobe', 3450], ['cantina', 3950],
  ['market', 4500], ['gate', 5000], ['church', 5600], ['tower', 6060],
];
const WAVES3: [number, Spawn[], boolean?][] = [
  [0, [['knife', 'R', 0, 1.2], ['rifle', 'R', 0, 2.6]]],
  [300, [['rifle', 'win', 800 + 0.2, 0.4], ['knife', 'R', 0, 1.2], ['rifle', 'door', 800, 2.2]]],
  [700, [['bomb', 'roof', 1380, 0.4], ['knife', 'L', 0, 1.6], ['brute', 'R', 0, 2.4]]],
  [1100, [['rifle', 'win', 800 + 0.8, 0.3], ['knife', 'R', 0, 1.0], ['lasso', 'R', 0, 1.8], ['bounty:sombra', 'R', 0, 3.0]], true],
  [1600, [['gatling', 'R', 0, 0.6], ['rifle', 'door', 1950, 1.6], ['knife', 'R', 0, 2.6]]],
  [2100, [['rifle', 'door', 2550, 0.5], ['knife', 'R', 0, 1.2], ['bomb', 'R', 0, 2.0], ['rifle', 'L', 0, 2.8]]],
  [2500, [['sniper', 'roof', 3000, 0.3], ['shield', 'R', 0, 1.2], ['bounty:morrow', 'R', 0, 2.4], ['knife', 'L', 0, 3.2]], true],
  [3050, [['rider', 'R', 0, 0.5], ['rifle', 'win', 3450 + 0.74, 1.3], ['knife', 'R', 0, 2.1], ['lasso', 'L', 0, 2.6]]],
  [3500, [['bomb', 'roof', 3950, 0.3], ['rifle', 'win', 3950 + 0.2, 0.8], ['brute', 'R', 0, 1.6], ['knife', 'R', 0, 2.4], ['bounty:toro', 'R', 0, 3.4]], true],
  [4000, [['sniper', 'roof', 4500, 0.4], ['gatling', 'R', 0, 1.2], ['knife', 'R', 0, 2.2], ['knife', 'L', 0, 2.8]]],
  [4450, [['rifle', 'door', 5000, 0.3], ['shield', 'R', 0, 1], ['rider', 'R', 0, 1.8], ['bomb', 'roof', 4500, 2.4], ['knife', 'R', 0, 3.2], ['brute', 'R', 0, 3.8]]],
];
const COVER3: [number, 'barrel' | 'crate'][] = [
  [620, 'barrel'], [1240, 'crate'], [1860, 'barrel'], [2460, 'crate'], [2900, 'barrel'], [3380, 'crate'], [3880, 'barrel'], [4420, 'crate'], [4940, 'barrel'],
];
export const STAGE3: StageDef = {
  n: 3, name: 'STAGE 3', sub: 'MISSION DEL ROSARIO', atlas: 'town3', sky: 'sky3', build: BUILD3, street: STREET3, end: 6230, bossX: 5260,
  waves: WAVES3, cover: COVER3, hooks: [700, 2300, 3880, 4980], ground: ['#a87850', '#7a5038', '#3a2420'], far: '#2a2a5a', night: 0.16,
  boss: 'calavera', bossName: 'SENORA CALAVERA', freed: 'MISSION DEL ROSARIO IS FREE', lost: 'SENORA CALAVERA RULES THE BORDER',
  kegs: [1180, 1720, 2480, 3300, 4150, 4380], music: 'stage',
};
