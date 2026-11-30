// Stage 1: Coldwater Gulch. Buildings come from the 'town' atlas; each building lists its walkable tops
// (one-way platforms), ladders, lasso hooks, doors and windows as fractions of its own frame (0..1, from the frame's top-left).
export const GROUND = 468;
export interface BDef { frame: number; scale: number; atlas?: string; plats: number[][]; ladders?: number[][]; hooks?: number[][]; doors?: number[]; windows?: number[][] }
// plats: [x0, x1, y]  ladders: [x, yTop]  hooks: [x, y]  doors: [x]  windows: [x, y]
const BUILD1: Record<string, BDef> = {
  store: { frame: 0, scale: 1, plats: [[0.02, 0.98, 0.425]], doors: [0.5], windows: [[0.23, 0.73], [0.77, 0.73]] },
  saloon: { frame: 1, scale: 1, plats: [[0.02, 0.98, 0.565]], ladders: [[0.015, 0.565]], hooks: [[0.5, 0.05]], doors: [0.5], windows: [[0.2, 0.36], [0.8, 0.36]] },
  bank: { frame: 2, scale: 1, plats: [[0.03, 0.97, 0.085]], doors: [0.5], windows: [[0.2, 0.62], [0.8, 0.62]] },
  hotel: { frame: 3, scale: 1, plats: [[0.02, 0.98, 0.575]], ladders: [[0.985, 0.575]], doors: [0.5], windows: [[0.2, 0.36], [0.8, 0.36]] },
  stable: { frame: 4, scale: 1, plats: [[0.02, 0.27, 0.37], [0.73, 0.98, 0.37]], hooks: [[0.5, 0.12]], doors: [0.5], windows: [[0.5, 0.2]] },
  tower: { frame: 5, scale: 1, plats: [[0.08, 0.92, 0.385]], ladders: [[0.72, 0.385, 1]], hooks: [] },
  depot: { frame: 6, scale: 1, plats: [[0.03, 0.97, 0.405]], doors: [0.5], windows: [[0.27, 0.68], [0.73, 0.68]] },
  sheriff: { frame: 7, scale: 1, plats: [[0.02, 0.98, 0.395]], doors: [0.45], windows: [[0.8, 0.68]] },
};
// street layout, left to right: [building, x]
const STREET1: [string, number][] = [
  ['store', 260], ['sheriff', 820], ['saloon', 1360], ['bank', 2080], ['hotel', 2620], ['stable', 3320], ['tower', 3980], ['saloon', 4380], ['bank', 4990], ['depot', 5300], ['tower', 5830],
];
const END1 = 6200, BOSSX1 = 5070; // camera locks at BOSS_X for the boss
// enemy waves: [camera x that triggers it, list of spawns]. Spawn: [kind, where, x(world), delay s]
// where: 'R' right edge, 'L' left edge, 'door' (x = building door), 'win' (x = window index in that building), 'roof'
export type Spawn = [string, string, number, number, number?];
const WAVES1: [number, Spawn[], boolean?][] = [
  [0, [['rifle', 'R', 0, 1.5], ['rifle', 'R', 0, 3.2]]],
  [300, [['knife', 'R', 0, 0.5], ['rifle', 'door', 820, 1.4], ['lasso', 'L', 0, 3.5]]],
  [700, [['bomb', 'R', 0, 0.3], ['rifle', 'roof', 980, 1.2], ['knife', 'L', 0, 2.5]]],
  [1100, [['rifle', 'win', 1360 + 0.25, 0.2], ['rifle', 'win', 1360 + 0.75, 1.0], ['rifle', 'door', 1360, 2], ['knife', 'R', 0, 2.6], ['bounty:kid', 'R', 0, 3.6]], true],
  [1600, [['brute', 'R', 0, 0.5], ['rifle', 'roof', 2080, 1.5], ['shield', 'R', 0, 2.6]]],
  [2000, [['bomb', 'roof', 2080, 0.4], ['knife', 'R', 0, 1.2], ['knife', 'R', 0, 1.7], ['rifle', 'L', 0, 2.8]]],
  [2400, [['rifle', 'win', 2620 + 0.3, 0.3], ['rifle', 'win', 2620 + 0.7, 1.3], ['bomb', 'R', 0, 2], ['bounty:sal', 'roof', 2620, 2.8], ['rider', 'R', 0, 4.5]], true],
  [3000, [['gatling', 'R', 0, 0.6], ['knife', 'roof', 3320, 1.4], ['rifle', 'R', 0, 2.4]]],
  [3500, [['rider', 'R', 0, 0.5], ['sniper', 'roof', 3980, 1.2], ['lasso', 'R', 0, 2], ['rifle', 'L', 0, 2.5], ['knife', 'R', 0, 3]]],
  [4000, [['rifle', 'win', 4380 + 0.25, 0.2], ['rifle', 'win', 4380 + 0.75, 0.8], ['bounty:jim', 'door', 4380, 1.6], ['bomb', 'R', 0, 2.6], ['shield', 'R', 0, 3.4], ['knife', 'R', 0, 4.2]], true],
  [4600, [['rider', 'R', 0, 0.4], ['lasso', 'R', 0, 1.6], ['brute', 'R', 0, 2.8], ['knife', 'L', 0, 2.2], ['bomb', 'roof', 4380, 3]]],
];
// barrels and crates along the street: [x, kind]. Enemy shots stop on them; a few hits break them.
const COVER1: [number, 'barrel' | 'crate'][] = [
  [560, 'barrel'], [1130, 'crate'], [1720, 'barrel'], [1930, 'crate'], [2480, 'barrel'], [2980, 'crate'], [3500, 'barrel'],
  [3760, 'crate'], [4270, 'barrel'], [4840, 'barrel'], [5200, 'crate'], [5640, 'barrel'],
];

// ---------------------------------------------------------------- the stages
// Each stage: its building atlas + layout, waves, cover, lasso poles, the look of the ground and sky, and its boss.
export interface StageDef {
  n: number; name: string; sub: string; atlas: string; sky: string; build: Record<string, BDef>; street: [string, number][];
  end: number; bossX: number; waves: [number, Spawn[], boolean?][]; cover: [number, 'barrel' | 'crate'][]; hooks: number[];
  ground: [string, string, string]; far: string; night: number; boss: string; bossName: string; freed: string; lost: string;
  kegs?: number[]; music: string;
}
import { STAGE2, STAGE3, STAGE4, STAGE5 } from './stages';
export const STAGES: StageDef[] = [
  { n: 1, name: 'STAGE 1', sub: 'COLDWATER GULCH', atlas: 'town', sky: 'sky', build: BUILD1, street: STREET1, end: END1, bossX: BOSSX1, waves: WAVES1, cover: COVER1,
    hooks: [640, 1880, 3100, 4900], ground: ['#c98a4c', '#a8653a', '#5e3020'], far: '#6a2a4c', night: 0, boss: 'boss', bossName: '"GENTLEMAN" GIDEON VANCE',
    freed: 'COLDWATER GULCH IS FREE', lost: 'THE CARTEL STILL RUNS COLDWATER GULCH', music: 'stage' },
  STAGE2, STAGE3, STAGE4, STAGE5,
];
export let STAGE: StageDef = STAGES[0];
export let BUILD = BUILD1, STREET = STREET1, LEVEL_END = END1, BOSS_X = BOSSX1, WAVES = WAVES1, COVER = COVER1;
export function setStage(n: number) {
  STAGE = STAGES[Math.max(0, Math.min(STAGES.length - 1, n - 1))];
  BUILD = STAGE.build; STREET = STAGE.street; LEVEL_END = STAGE.end; BOSS_X = STAGE.bossX; WAVES = STAGE.waves; COVER = STAGE.cover;
}
