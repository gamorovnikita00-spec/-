import type { WeaponDef, WeaponInst } from './weapons';

export interface Bullet {
  x: number; y: number; vx: number; vy: number;
  dmg: number; r: number; life: number; maxLife: number;
  friendly: boolean; style: string;
  pierce: number; bounce: number; blast: number; burn: number; slow: number; homing: number; knock: number;
  crit: boolean; hits: number[]; fuse: boolean; pull: number; tick: number;
  ang: number; accel: number; friction: number;
  boom: { phase: number; ox: number; oy: number; dist: number } | null;
  wave: boolean;
  spawn: number;
  tracer: string | null; // id косметики-трассера (только у пуль игрока)
  tr: { x: number; y: number }[]; // последние точки полёта для трассера
}

export interface EnemyDef {
  id: string; name: string; hp: number; speed: number; r: number; sprite: string; ai: string;
  contact: number; minFloor: number; weight: number; cost: number; coins: [number, number];
  held?: string; fly?: boolean; scale?: number; boss?: boolean; immovable?: boolean;
}

// кат-сцена смены фазы финального босса (см. engine.startPhaseCut)
export interface CutScene {
  stage: 'intro' | 'talk' | 'outro'; t: number; clock: number;
  zoom: number; bars: number; // текущий наезд камеры и высота чёрных полос (0..1)
  lines: { who: 'boss' | 'hero'; text: string }[]; li: number; chars: number;
  boss: Enemy; phase: number; switched: boolean;
}

export interface Enemy {
  id: number; def: EnemyDef; x: number; y: number; vx: number; vy: number; mx: number; my: number;
  hp: number; maxHp: number; r: number; t: number; st: string; stT: number; cd: number; cd2: number;
  face: 1 | -1; flash: number; burn: number; burnT: number; slow: number; elite: boolean; spawn: number;
  anim: number; aim: number; warn: number; z: number; alpha: number; room: number; dead: boolean;
  contactCd: number; n: number; tx: number; ty: number; invuln: boolean; squash: number; seed: number;
  stuckT: number; steerT: number; steerA: number; jam: number;
  phase: number; // фаза финального босса (1–3)
  pend: { x: number; y: number; t: number; max?: number; kind: string }[];
  shownPhase?: number; // фаза, облик которой сейчас виден (меняется в середине кат-сцены) // отложенные удары финального босса (метеоры, столбы)
  // анимация ходьбы и смерти
  walkPhase: number; walkBlend: number; bobY: number; dying: number; bornT: number;
}

export interface Player {
  hero: HeroDef;
  x: number; y: number; vx: number; vy: number;
  hp: number; maxHp: number; armor: number; maxArmor: number; energy: number; maxEnergy: number;
  weapons: [WeaponInst, WeaponInst | null]; cur: number;
  aim: number; face: 1 | -1; walkT: number; moving: boolean;
  // анимация: фаза шага идёт от пройденного пути, blend плавно гасит походку на остановке
  rageT: number; // берсерк: сколько секунд ещё действует ярость
  rateT: number; // ворон: сколько секунд ещё действует ускорение стрельбы
  walkPhase: number; walkBlend: number; idleT: number; turnT: number; stepParity: number;
  bobY: number; scaleX: number; scaleY: number; animFrame: number; squashT: number; hurtT: number;
  trail: { x: number; y: number; t: number }[]; deathT: number;
  invuln: number; armorT: number; armorTick: number; flash: number;
  skillCd: number; dual: number; buff: number; dash: { t: number; dx: number; dy: number } | null;
  charge: number; spin: number; swing: { t: number; max: number; dir: number; arc: number; ang: number; w: WeaponDef } | null;
  kick: number; coins: number;
  queue: { t: number; w: WeaponInst; frac: number }[];
  mods: { dmg: number; rate: number; crit: number; speed: number; pierce: number; vamp: number; magnet: number; armorRegen: number;
    // баффы пуль (за победу над боссом): добавляются к каждой выпущенной пуле
    bounce: number; slow: number; burn: number; homing: number; blast: number; wdmg: number };
  clickT: number;
}

export interface HeroDef {
  id: string; name: string; title: string; desc: string; skillName: string; skillDesc: string; skillCd: number;
  hp: number; armor: number; energy: number; speed: number; weapons: [string, string | null]; color: string;
  price?: number; // цена в 🪙 для источника 'shop'
  rarity: Rarity;
  source: 'free' | 'shop' | 'chest'; // free — с начала игры, shop — магазин за 🪙, chest — только из сундуков
}

export type Rarity = 'common' | 'rare' | 'epic' | 'mythic' | 'legendary';

export interface Pickup { x: number; y: number; vx: number; vy: number; type: 'coin' | 'energy' | 'heart' | 'armor'; val: number; t: number }
export interface WeaponDrop { x: number; y: number; def: WeaponDef; t: number }
export interface Chest { x: number; y: number; tier: number; open: boolean; t: number }
export interface Prop { x: number; y: number; tx: number; ty: number; kind: 'crate' | 'barrel' | 'pillar' | 'tree' | 'gifts'; hp: number; flash: number }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; grav: number; fric: number; glow?: boolean }
export interface FloatText { x: number; y: number; text: string; color: string; t: number; vy: number; size: number }
export interface Turret { x: number; y: number; t: number; cd: number; aim: number }

export type Fx =
  | { type: 'slash'; x: number; y: number; ang: number; arc: number; reach: number; dir: number; t: number; max: number; color: string }
  | { type: 'beam'; x0: number; y0: number; x1: number; y1: number; w: number; t: number; max: number; color: string; core: string }
  | { type: 'chain'; pts: { x: number; y: number }[]; t: number; max: number }
  | { type: 'ring'; x: number; y: number; r0: number; r1: number; t: number; max: number; color: string }
  | { type: 'blast'; x: number; y: number; r: number; t: number; max: number }
  | { type: 'thrust'; x: number; y: number; ang: number; len: number; t: number; max: number }
  | { type: 'warnline'; x: number; y: number; ang: number; len: number; t: number; max: number };
