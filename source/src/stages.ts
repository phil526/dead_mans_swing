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
  // the Golden Spur: you go in through the bat-wing doors and come back out of the big top-floor window (saloon.ts)
  spur: { frame: 0, scale: 1, atlas: 'spur', plats: [[0.03, 0.97, 0.665], [0.05, 0.95, 0.47], [0.06, 0.52, 0.262], [0.79, 0.94, 0.262]], ladders: [[0.985, 0.665]], doors: [0.312],
    windows: [[0.19, 0.557], [0.425, 0.557], [0.647, 0.557], [0.846, 0.557], [0.217, 0.367], [0.402, 0.367]] },
};
const STREET2: [string, number][] = [
  ['assay', 260], ['rest', 800], ['powder', 1400], ['smithy', 1960], ['headframe', 2560], ['spur', 2970], ['assay', 3560], ['powder', 4050],
  ['tipple', 4560], ['magazine', 5150], ['headframe', 5560], ['mine', 5870],
];
const WAVES2: [number, Spawn[], boolean?][] = [
  [0, [['bomb', 'R', 0, 1.4], ['rifle', 'R', 0, 3.0]]],
  [300, [['rifle', 'win', 800 + 0.17, 0.4], ['knife', 'R', 0, 1.2], ['rifle', 'door', 800, 2.2]]],
  [700, [['bomb', 'roof', 1400, 0.4], ['knife', 'L', 0, 1.6], ['brute', 'R', 0, 2.4]]],
  [1100, [['rifle', 'win', 1400 + 0.25, 0.2], ['rifle', 'win', 1400 + 0.75, 0.9], ['bomb', 'door', 1400, 1.8], ['knife', 'R', 0, 2.6], ['bounty:dusty', 'R', 0, 3.6]], true],
  [1600, [['gatling', 'R', 0, 0.6], ['rifle', 'door', 1960, 1.6], ['lasso', 'R', 0, 2.6]]],
  [2100, [['sniper', 'roof', 2560, 0.5], ['knife', 'R', 0, 1.2], ['bomb', 'R', 0, 2.0], ['rifle', 'L', 0, 2.8]]],
  [2500, [['rifle', 'win', 2970 + 0.19, 0.3], ['rifle', 'win', 2970 + 0.647, 1.1], ['shield', 'R', 0, 1.8], ['bounty:pete', 'door', 2970, 2.8], ['bomb', 'roof', 2970, 3.6]], true],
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

// ---------------------------------------------------------------- STAGE 4: Salvation Crossing (Brother Ezekiel Cole), at dusk
const BUILD4: Record<string, BDef> = {
  store: { frame: 0, scale: 1.05, plats: [[0.03, 0.97, 0.5]], ladders: [[0.98, 0.5]], doors: [0.35], windows: [[0.73, 0.73]] },
  boarding: { frame: 1, scale: 1.05, plats: [[0.03, 0.97, 0.08], [0.04, 0.96, 0.52]], ladders: [[0.02, 0.52]], doors: [0.5], windows: [[0.2, 0.32], [0.8, 0.32], [0.2, 0.78], [0.8, 0.78]] },
  tent: { frame: 2, scale: 1, plats: [], doors: [0.5] },
  tower: { frame: 3, scale: 1, plats: [[0.08, 0.92, 0.47]], ladders: [[0.13, 0.47, 1]], hooks: [[0.5, 0.04]] },
  smithy: { frame: 4, scale: 1.05, plats: [[0.02, 0.98, 0.26]], ladders: [[0.985, 0.26]] },
  gallows: { frame: 5, scale: 1, plats: [[0.3, 0.98, 0.57]], ladders: [[0.2, 0.57, 1]] },
  ferry: { frame: 6, scale: 1.05, plats: [[0.08, 0.82, 0.25]], ladders: [[0.07, 0.25]], doors: [0.66], windows: [[0.31, 0.55]] },
  church: { frame: 7, scale: 1.1, plats: [[0.1, 0.9, 0.66]], ladders: [[0.03, 0.66]], doors: [0.5], windows: [[0.5, 0.45], [0.25, 0.82], [0.75, 0.82]] },
};
const STREET4: [string, number][] = [
  ['store', 260], ['boarding', 800], ['tent', 1350], ['tower', 1960], ['smithy', 2450], ['gallows', 2980], ['store', 3520], ['boarding', 4000],
  ['ferry', 4560], ['tower', 5080], ['church', 5600], ['smithy', 6000],
];
const WAVES4: [number, Spawn[], boolean?][] = [
  [0, [['bomb', 'R', 0, 1.2], ['knife', 'R', 0, 2.2], ['rifle', 'R', 0, 3.2]]],
  [300, [['rifle', 'win', 800 + 0.2, 0.4], ['bomb', 'roof', 800, 1.0], ['knife', 'R', 0, 1.8], ['rifle', 'door', 800, 2.6]]],
  [700, [['knife', 'door', 1350, 0.4], ['knife', 'L', 0, 1.2], ['brute', 'R', 0, 2.2], ['bomb', 'R', 0, 3.0]]],
  [1100, [['rifle', 'win', 800 + 0.8, 0.3], ['lasso', 'R', 0, 1.0], ['bomb', 'R', 0, 1.8], ['bounty:deacon', 'R', 0, 3.0]], true],
  [1600, [['sniper', 'roof', 1960, 0.4], ['gatling', 'R', 0, 1.2], ['knife', 'R', 0, 2.4], ['rifle', 'L', 0, 3.0]]],
  [2100, [['bomb', 'roof', 2450, 0.4], ['rider', 'R', 0, 1.2], ['knife', 'R', 0, 2.0], ['brute', 'R', 0, 3.0]]],
  [2500, [['rifle', 'roof', 2980, 0.3], ['shield', 'R', 0, 1.0], ['bounty:hank', 'R', 0, 2.2], ['bomb', 'L', 0, 3.0]], true],
  [3050, [['rifle', 'win', 3520 + 0.73, 0.6], ['knife', 'R', 0, 1.2], ['lasso', 'R', 0, 2.0], ['knife', 'L', 0, 2.8], ['rider', 'R', 0, 3.6]]],
  [3500, [['bomb', 'roof', 4000, 0.3], ['rifle', 'win', 4000 + 0.2, 0.8], ['brute', 'R', 0, 1.6], ['knife', 'R', 0, 2.4], ['bounty:bertha', 'R', 0, 3.4]], true],
  [4000, [['sniper', 'roof', 4560, 0.4], ['gatling', 'R', 0, 1.2], ['bomb', 'R', 0, 2.2], ['knife', 'L', 0, 2.8], ['shield', 'R', 0, 3.4]]],
  [4450, [['rifle', 'door', 4560, 0.3], ['shield', 'R', 0, 1], ['rider', 'R', 0, 1.8], ['bomb', 'roof', 4560, 2.4], ['knife', 'R', 0, 3.2], ['brute', 'R', 0, 3.8]]],
];
const COVER4: [number, 'barrel' | 'crate'][] = [
  [640, 'crate'], [1240, 'barrel'], [1880, 'crate'], [2380, 'barrel'], [2900, 'crate'], [3420, 'barrel'], [3900, 'crate'], [4460, 'barrel'], [4980, 'crate'],
];
export const STAGE4: StageDef = {
  n: 4, name: 'STAGE 4', sub: 'SALVATION CROSSING', atlas: 'town4', sky: 'sky4', build: BUILD4, street: STREET4, end: 6230, bossX: 5260,
  waves: WAVES4, cover: COVER4, hooks: [700, 2300, 3880, 4980], ground: ['#9a6a48', '#6a4232', '#2e1a18'], far: '#3a1a2a', night: 0.05,
  boss: 'ezekiel', bossName: 'BROTHER EZEKIEL COLE', freed: 'SALVATION CROSSING IS FREE', lost: 'BROTHER EZEKIEL\'S FIRE SPREADS ACROSS THE TERRITORY',
  kegs: [1180, 1760, 2420, 3300, 4150, 4400], music: 'stage',
};

// ---------------------------------------------------------------- STAGE 5: IRONHAND RAILHEAD (dawn, Colonel Augustus Thorne)
const BUILD5: Record<string, BDef> = {
  foundry: { frame: 0, scale: 1.05, plats: [[0.22, 0.98, 0.49]], ladders: [[0.985, 0.49]], windows: [[0.17, 0.78]] },
  warehouse: { frame: 1, scale: 1.05, plats: [[0.02, 0.98, 0.82]], windows: [[0.2, 0.42], [0.8, 0.42]] },
  railcar: { frame: 2, scale: 1.05, plats: [[0.06, 0.94, 0.13]], ladders: [[0.03, 0.13]], windows: [[0.3, 0.42], [0.72, 0.42]] },
  signal: { frame: 3, scale: 1, plats: [[0.1, 0.8, 0.45]], ladders: [[0.28, 0.45, 1]], hooks: [[0.42, 0.05]] },
  engine: { frame: 4, scale: 1.05, plats: [[0.03, 0.25, 0.44], [0.75, 0.97, 0.44]], ladders: [[0.02, 0.44]], doors: [0.5] },
  tipple: { frame: 5, scale: 1, plats: [[0.08, 0.58, 0.49]], ladders: [[0.06, 0.49]], hooks: [[0.35, 0.06]] },
  depot: { frame: 6, scale: 1.05, plats: [[0.08, 0.92, 0.61]], ladders: [[0.03, 0.61]], doors: [0.52], windows: [[0.27, 0.47], [0.77, 0.47], [0.27, 0.82], [0.77, 0.82]] },
  fort: { frame: 7, scale: 1.1, plats: [[0.04, 0.96, 0.27]], ladders: [[0.02, 0.27]], doors: [0.5] },
};
const STREET5: [string, number][] = [
  ['foundry', 260], ['warehouse', 800], ['railcar', 1350], ['signal', 1960], ['engine', 2450], ['tipple', 2980], ['depot', 3520], ['foundry', 4000],
  ['railcar', 4560], ['signal', 5080], ['fort', 5560], ['engine', 6000],
];
const WAVES5: [number, Spawn[], boolean?][] = [
  [0, [['rifle', 'R', 0, 1.0], ['knife', 'R', 0, 1.8], ['shield', 'R', 0, 2.8], ['bomb', 'R', 0, 3.6]]],
  [300, [['rifle', 'win', 800 + 0.2, 0.4], ['rifle', 'win', 800 + 0.8, 1.0], ['knife', 'R', 0, 1.8], ['brute', 'R', 0, 2.8]]],
  [700, [['sniper', 'roof', 1350, 0.4], ['rifle', 'win', 1350 + 0.3, 1.0], ['knife', 'L', 0, 1.8], ['gatling', 'R', 0, 2.6]]],
  [1100, [['bomb', 'R', 0, 0.6], ['shield', 'R', 0, 1.4], ['lasso', 'R', 0, 2.2], ['bounty:krupp', 'R', 0, 3.2]], true],
  [1600, [['sniper', 'roof', 1960, 0.4], ['rider', 'R', 0, 1.2], ['knife', 'R', 0, 2.2], ['rifle', 'L', 0, 3.0], ['bomb', 'R', 0, 3.6]]],
  [2100, [['rifle', 'door', 2450, 0.4], ['bomb', 'roof', 2450, 1.0], ['brute', 'R', 0, 1.8], ['knife', 'R', 0, 2.6], ['shield', 'R', 0, 3.4]]],
  [2500, [['rifle', 'roof', 2980, 0.3], ['gatling', 'R', 0, 1.0], ['bounty:silk', 'R', 0, 2.2], ['knife', 'L', 0, 3.0]], true],
  [3050, [['rifle', 'win', 3520 + 0.27, 0.4], ['rifle', 'win', 3520 + 0.77, 1.0], ['bomb', 'roof', 3520, 1.6], ['knife', 'R', 0, 2.2], ['rider', 'R', 0, 3.0], ['lasso', 'L', 0, 3.6]]],
  [3500, [['bomb', 'roof', 4000, 0.3], ['rifle', 'win', 4000 + 0.17, 0.8], ['brute', 'R', 0, 1.6], ['shield', 'R', 0, 2.4], ['bounty:rook', 'R', 0, 3.4]], true],
  [4000, [['sniper', 'roof', 4560, 0.4], ['rifle', 'win', 4560 + 0.72, 1.0], ['gatling', 'R', 0, 1.6], ['knife', 'L', 0, 2.4], ['bomb', 'R', 0, 3.0], ['shield', 'R', 0, 3.6]]],
  [4450, [['rifle', 'roof', 4560, 0.3], ['shield', 'R', 0, 1], ['rider', 'R', 0, 1.8], ['brute', 'R', 0, 2.4], ['knife', 'R', 0, 3.2], ['bomb', 'L', 0, 3.8]]],
];
const COVER5: [number, 'barrel' | 'crate'][] = [
  [640, 'crate'], [1240, 'barrel'], [1880, 'crate'], [2380, 'barrel'], [2900, 'crate'], [3420, 'barrel'], [3900, 'crate'], [4460, 'barrel'], [4980, 'crate'],
];
export const STAGE5: StageDef = {
  n: 5, name: 'STAGE 5', sub: 'IRONHAND RAILHEAD', atlas: 'town5', sky: 'sky5', build: BUILD5, street: STREET5, end: 6230, bossX: 5260,
  waves: WAVES5, cover: COVER5, hooks: [700, 2300, 3880, 4980], ground: ['#8a7464', '#5a4a44', '#221c1e'], far: '#3c3448', night: 0.03,
  boss: 'thorne', bossName: 'COLONEL AUGUSTUS THORNE', freed: 'THE IRONHAND CARTEL HAS FALLEN', lost: 'THE IRONHAND CARTEL RULES THE TERRITORY',
  kegs: [1180, 1760, 2420, 3300, 4150, 4400], music: 'stage',
};
