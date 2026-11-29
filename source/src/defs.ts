// Frame maps and stats for the two bounty hunters.
export const VW = 960, VH = 540;
export interface HeroFrames {
  run: number[]; idle: number; aimF: number; aimD: number; aimU: number; crouch: number; special: number;
  rise: number; fall: number; aimDown: number; slide: number; hurt: number; down: number;
  knock: number; getup: number; climb: number[]; victory: number; holster: number;
  aimDD?: number; aimSD?: number; walkDD?: number[]; kneel20?: number; kneel45?: number; kneel70?: number;
  swing?: number; lasso?: number; lever?: number;
}
export interface HeroDef {
  id: 'deuce' | 'mars'; name: string; full: string; col: string;
  speed: number; jump: number; fireGap: number; bulletSpeed: number; bulletLife: number; dmg: number; pierce: boolean;
  frames: HeroFrames; moveName: string; specialName: string;
}
export const HEROES: Record<'deuce' | 'mars', HeroDef> = {
  deuce: {
    id: 'deuce', name: 'DEUCE', full: 'JONAH "DEUCE" CALLOWAY', col: '#d23a3a',
    speed: 255, jump: 800, fireGap: 0.11, bulletSpeed: 980, bulletLife: 0.42, dmg: 1, pierce: false,
    moveName: 'SLIDE', specialName: 'FAN THE HAMMER',
    frames: { run: [0, 1, 2, 3, 4, 5], idle: 6, aimF: 7, aimD: 8, aimU: 9, crouch: 10, special: 11, rise: 12, fall: 13, aimDown: 14, slide: 15, hurt: 16, down: 17, knock: 18, getup: 19, climb: [20, 21], victory: 22, holster: 23, aimDD: 24, aimSD: 25, walkDD: [26, 27, 24, 27], kneel20: 28, kneel45: 29, kneel70: 30 },
  },
  mars: {
    id: 'mars', name: 'MARS', full: 'MARISOL "MARS" VEGA', col: '#e0b64a',
    speed: 225, jump: 820, fireGap: 0.42, bulletSpeed: 1350, bulletLife: 0.5, dmg: 1, pierce: false,
    moveName: 'DASH', specialName: 'DEAD EYE',
    frames: { run: [0, 1, 2, 3, 4, 5], idle: 6, aimF: 7, aimD: 8, aimU: 9, crouch: 10, lever: 11, special: 10, rise: 12, fall: 13, aimDown: 14, swing: 15, hurt: 16, down: 17, slide: 17, knock: 18, getup: 19, climb: [20, 21], lasso: 22, victory: 23, holster: 23, aimDD: 24, aimSD: 25, walkDD: [26, 27, 24, 27], kneel20: 28, kneel45: 29, kneel70: 30 },
  },
};
