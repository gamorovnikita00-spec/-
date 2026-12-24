export type FireMode = 'bullet' | 'beam' | 'chain' | 'melee' | 'thrust' | 'slam' | 'boomerang';

export interface WeaponDef {
  id: string;
  name: string;
  desc: string;
  rarity: number; // 0..4
  kind: 'gun' | 'melee' | 'magic' | 'bow';
  mode: FireMode;
  dmg: number;
  rate: number; // shots per second
  cost: number; // energy per shot
  pellets: number;
  spread: number; // degrees (random cone)
  fan: boolean; // evenly spaced pellets
  speed: number;
  life: number;
  r: number;
  style: string;
  pierce: number;
  bounce: number;
  blast: number; // explosion radius
  burn: number;
  slow: number;
  homing: number;
  knock: number;
  crit: number;
  charge: number;
  spin: number; // spin-up time (0 = none)
  burst: number;
  burstGap: number;
  arc: number; // melee arc (deg)
  reach: number;
  pull: number;
  recoil: number;
  shake: number;
  fuse: boolean;
  wave: boolean;
  chain: number;
  pivot: [number, number];
  muzzle: number;
  sfx: string;
}

export const RARITY_COLORS = ['#d5dbea', '#5fe08e', '#4aa8ff', '#c07cff', '#ffb02e'];
export const RARITY_NAMES = ['Обычное', 'Необычное', 'Редкое', 'Эпическое', 'Легендарное'];

const base: Omit<WeaponDef, 'id' | 'name' | 'desc' | 'rarity' | 'kind' | 'mode' | 'dmg' | 'rate' | 'cost' | 'pivot' | 'muzzle'> = {
  pellets: 1, spread: 0, fan: false, speed: 260, life: 0.8, r: 2, style: 'bullet', pierce: 0, bounce: 0, blast: 0,
  burn: 0, slow: 0, homing: 0, knock: 20, crit: 0, charge: 0, spin: 0, burst: 1, burstGap: 0.06, arc: 100,
  reach: 28, pull: 0, recoil: 1.5, shake: 0, fuse: false, wave: false, chain: 0, sfx: 'shoot',
};

type Partial2 = Partial<WeaponDef> & Pick<WeaponDef, 'id' | 'name' | 'desc' | 'rarity' | 'kind' | 'mode' | 'dmg' | 'rate' | 'cost' | 'pivot' | 'muzzle'>;
const W = (d: Partial2): WeaponDef => ({ ...base, ...d } as WeaponDef);

export const WEAPONS: WeaponDef[] = [
  // ---- common ----
  W({ id: 'pistol', name: 'Старый пистолет', desc: 'Надёжный и бесплатный', rarity: 0, kind: 'gun', mode: 'bullet', dmg: 6, rate: 4.5, cost: 0, spread: 2, speed: 280, life: 0.7, pivot: [3, 1], muzzle: 6 }),
  W({ id: 'smg', name: 'Скорострел', desc: 'Море свинца, но разброс', rarity: 0, kind: 'gun', mode: 'bullet', dmg: 3.5, rate: 13, cost: 0.7, spread: 9, speed: 270, life: 0.6, style: 'smg', pivot: [3, 1], muzzle: 10, sfx: 'shoot2' }),
  W({ id: 'bow', name: 'Охотничий лук', desc: 'Зажми для натяжения. Пробивает', rarity: 0, kind: 'bow', mode: 'bullet', dmg: 11, rate: 6, cost: 0, charge: 0.7, speed: 220, life: 1.1, style: 'arrow', pierce: 1, r: 2, pivot: [1, 7], muzzle: 6, recoil: 0, sfx: 'bow' }),
  W({ id: 'staff', name: 'Посох искр', desc: 'Самонаводящиеся шары', rarity: 0, kind: 'magic', mode: 'bullet', dmg: 8, rate: 2.8, cost: 1.5, speed: 170, life: 1.6, style: 'orb', homing: 5, r: 3, pivot: [2, 2], muzzle: 15, sfx: 'magic', recoil: 0.5 }),
  W({ id: 'sword', name: 'Рыцарский меч', desc: 'Отбивает вражеские снаряды', rarity: 0, kind: 'melee', mode: 'melee', dmg: 14, rate: 2.6, cost: 0, arc: 120, reach: 30, knock: 90, pivot: [2, 2], muzzle: 0, sfx: 'swing' }),
  W({ id: 'dagger', name: 'Кинжал', desc: 'Быстрый, высокий шанс крита', rarity: 0, kind: 'melee', mode: 'melee', dmg: 7, rate: 6, cost: 0, arc: 75, reach: 22, crit: 0.2, knock: 30, pivot: [2, 1], muzzle: 0, sfx: 'swing' }),
  W({ id: 'wrench', name: 'Гаечный ключ', desc: 'Тяжёлый ремонт черепов', rarity: 0, kind: 'melee', mode: 'melee', dmg: 12, rate: 3.2, cost: 0, arc: 100, reach: 26, knock: 110, pivot: [2, 1], muzzle: 0, sfx: 'swing' }),
  // ---- uncommon ----
  W({ id: 'revolver', name: 'Револьвер', desc: 'Медленно, но больно', rarity: 1, kind: 'gun', mode: 'bullet', dmg: 18, rate: 2.2, cost: 2, spread: 0.5, speed: 340, life: 0.9, style: 'heavy', knock: 70, r: 3, shake: 1.5, pivot: [3, 1], muzzle: 8, recoil: 3, sfx: 'shoot3' }),
  W({ id: 'rifle', name: 'Штурмовая винтовка', desc: 'Универсальная классика', rarity: 1, kind: 'gun', mode: 'bullet', dmg: 6.5, rate: 8, cost: 1, spread: 3.5, speed: 320, life: 0.8, style: 'rifle', pivot: [6, 1], muzzle: 13, sfx: 'shoot2' }),
  W({ id: 'shotgun', name: 'Дробовик', desc: '7 дробин в упор', rarity: 1, kind: 'gun', mode: 'bullet', dmg: 3.6, rate: 1.6, cost: 3, pellets: 7, spread: 30, speed: 250, life: 0.42, knock: 50, shake: 2, pivot: [6, 1], muzzle: 13, recoil: 4, sfx: 'shotgun' }),
  W({ id: 'frost', name: 'Ледяной пистолет', desc: 'Замедляет врагов', rarity: 1, kind: 'gun', mode: 'bullet', dmg: 5, rate: 6, cost: 1, spread: 4, speed: 230, life: 0.8, style: 'ice', slow: 2.2, r: 3, pivot: [3, 1], muzzle: 10, sfx: 'ice' }),
  W({ id: 'ricochet', name: 'Рикошетчик', desc: 'Пули отскакивают от стен', rarity: 1, kind: 'gun', mode: 'bullet', dmg: 6, rate: 6, cost: 1, spread: 3, speed: 260, life: 1.6, style: 'ricochet', bounce: 4, r: 2.5, pivot: [3, 1], muzzle: 9, sfx: 'shoot2' }),
  W({ id: 'crossbow', name: 'Арбалет', desc: 'Очередь из 3 болтов', rarity: 1, kind: 'bow', mode: 'bullet', dmg: 9, rate: 1.8, cost: 1.5, burst: 3, burstGap: 0.07, spread: 3, speed: 380, life: 0.8, style: 'bolt', pierce: 1, pivot: [3, 3], muzzle: 11, sfx: 'bow' }),
  W({ id: 'katana', name: 'Катана', desc: 'Стремительные взмахи, крит 20%', rarity: 1, kind: 'melee', mode: 'melee', dmg: 11, rate: 4, cost: 0, arc: 95, reach: 34, crit: 0.2, knock: 50, pivot: [4, 1], muzzle: 0, sfx: 'swing' }),
  W({ id: 'spear', name: 'Копьё', desc: 'Длинный укол сквозь строй', rarity: 1, kind: 'melee', mode: 'thrust', dmg: 17, rate: 2.2, cost: 0, reach: 50, knock: 100, pivot: [4, 2], muzzle: 0, sfx: 'swing' }),
  W({ id: 'boomerang', name: 'Бумеранг', desc: 'Возвращается и бьёт дважды', rarity: 1, kind: 'gun', mode: 'boomerang', dmg: 10, rate: 1.6, cost: 0, speed: 230, life: 0.9, style: 'boom', pierce: 99, r: 5, pivot: [4, 4], muzzle: 4, sfx: 'swing' }),
  // ---- rare ----
  W({ id: 'boomstick', name: 'Двустволка', desc: '12 дробин — стена огня', rarity: 2, kind: 'gun', mode: 'bullet', dmg: 3.8, rate: 0.95, cost: 5, pellets: 12, spread: 42, speed: 260, life: 0.5, knock: 90, shake: 4, pivot: [5, 2], muzzle: 12, recoil: 6, sfx: 'shotgun' }),
  W({ id: 'sniper', name: 'Снайперская винтовка', desc: 'Пробивает до 4 врагов', rarity: 2, kind: 'gun', mode: 'bullet', dmg: 48, rate: 0.9, cost: 5, speed: 700, life: 1.2, style: 'sniper', pierce: 3, r: 3, knock: 120, shake: 3, pivot: [8, 4], muzzle: 15, recoil: 5, sfx: 'sniper' }),
  W({ id: 'grenade', name: 'Гранатомёт', desc: 'Отскакивающие гранаты', rarity: 2, kind: 'gun', mode: 'bullet', dmg: 24, rate: 1.4, cost: 5, speed: 200, life: 1.0, style: 'grenade', blast: 42, bounce: 3, fuse: true, r: 3, shake: 2, pivot: [3, 2], muzzle: 9, recoil: 3, sfx: 'thump' }),
  W({ id: 'laser', name: 'Лазерная винтовка', desc: 'Мгновенный луч, пронзает всех', rarity: 2, kind: 'gun', mode: 'beam', dmg: 8, rate: 5, cost: 1.5, reach: 240, pierce: 99, style: 'laser', pivot: [4, 2], muzzle: 16, sfx: 'laser' }),
  W({ id: 'flame', name: 'Огнемёт', desc: 'Поджигает всё на пути', rarity: 2, kind: 'gun', mode: 'bullet', dmg: 2.2, rate: 22, cost: 0.35, spread: 16, speed: 150, life: 0.36, style: 'fire', pierce: 99, burn: 2.5, r: 4, knock: 5, pivot: [4, 2], muzzle: 12, recoil: 0.3, sfx: 'flame' }),
  W({ id: 'firestaff', name: 'Посох огня', desc: 'Огненный шар со взрывом', rarity: 2, kind: 'magic', mode: 'bullet', dmg: 14, rate: 1.5, cost: 3, speed: 190, life: 1.2, style: 'fireball', blast: 32, burn: 3, r: 4, pivot: [2, 2], muzzle: 16, sfx: 'magic', recoil: 1 }),
  W({ id: 'axe', name: 'Боевой топор', desc: 'Широкий размах, огромный урон', rarity: 2, kind: 'melee', mode: 'melee', dmg: 30, rate: 1.3, cost: 0, arc: 165, reach: 34, knock: 150, shake: 2, pivot: [3, 2], muzzle: 0, sfx: 'swing' }),
  W({ id: 'scythe', name: 'Коса', desc: 'Огромная дуга — косит толпу', rarity: 2, kind: 'melee', mode: 'melee', dmg: 17, rate: 2.0, cost: 0, arc: 215, reach: 38, knock: 70, pivot: [3, 2], muzzle: 0, sfx: 'swing' }),
  // ---- epic ----
  W({ id: 'minigun', name: 'Мясорубка', desc: 'Раскручивается до бешеной скорости', rarity: 3, kind: 'gun', mode: 'bullet', dmg: 4, rate: 21, cost: 0.55, spread: 9, speed: 300, life: 0.7, style: 'smg', spin: 1.3, knock: 15, pivot: [5, 3], muzzle: 14, sfx: 'shoot2', recoil: 1 }),
  W({ id: 'rocket', name: 'Ракетница', desc: 'Взрывная мощь', rarity: 3, kind: 'gun', mode: 'bullet', dmg: 30, rate: 1.1, cost: 8, speed: 170, life: 1.5, style: 'rocket', blast: 40, r: 3, shake: 3, pivot: [5, 2], muzzle: 17, recoil: 4, sfx: 'thump' }),
  W({ id: 'tesla', name: 'Тесла-пушка', desc: 'Молния перескакивает между врагами', rarity: 3, kind: 'gun', mode: 'chain', dmg: 11, rate: 3.5, cost: 2, reach: 150, chain: 5, style: 'zap', pivot: [3, 2], muzzle: 14, sfx: 'zap' }),
  W({ id: 'hammer', name: 'Молот титана', desc: 'Сотрясает землю вокруг', rarity: 3, kind: 'melee', mode: 'slam', dmg: 38, rate: 0.85, cost: 0, reach: 44, knock: 200, shake: 5, pivot: [3, 2], muzzle: 0, sfx: 'slam' }),
  // ---- legendary ----
  W({ id: 'railgun', name: 'Рельсотрон', desc: 'Заряд — и луч прошивает комнату', rarity: 4, kind: 'gun', mode: 'beam', dmg: 130, rate: 1.6, cost: 14, charge: 0.9, reach: 420, pierce: 99, style: 'rail', shake: 6, pivot: [4, 2], muzzle: 18, recoil: 7, sfx: 'rail' }),
  W({ id: 'void', name: 'Бездна', desc: 'Чёрная дыра притягивает и рвёт', rarity: 4, kind: 'magic', mode: 'bullet', dmg: 6, rate: 0.7, cost: 14, speed: 60, life: 2.4, style: 'void', pierce: 99, pull: 70, blast: 56, r: 7, shake: 3, pivot: [3, 2], muzzle: 12, sfx: 'void' }),
  W({ id: 'flamesword', name: 'Пламенный клинок', desc: 'Взмах и огненная волна', rarity: 4, kind: 'melee', mode: 'melee', dmg: 22, rate: 2.4, cost: 0, arc: 135, reach: 36, wave: true, burn: 3, knock: 90, pivot: [3, 2], muzzle: 0, sfx: 'swing' }),
  // ---- новые: покупаются в магазине лобби, но падают и из сундуков ----
  W({ id: 'shuriken', name: 'Сюрикен', desc: 'Рикошетит от стен трижды', rarity: 1, kind: 'gun', mode: 'bullet', dmg: 5, rate: 7, cost: 0.5, spread: 4, speed: 250, life: 0.9, style: 'ricochet', bounce: 3, r: 2.5, pivot: [4, 3], muzzle: 4 }),
  W({ id: 'flail', name: 'Кистень', desc: 'Широкий размах цепом, 150°', rarity: 1, kind: 'melee', mode: 'melee', dmg: 13, rate: 1.9, cost: 0, arc: 150, reach: 38, knock: 130, pivot: [2, 1], muzzle: 0, sfx: 'swing' }),
  W({ id: 'harpoon', name: 'Гарпун', desc: 'Прошивает двух врагов насквозь', rarity: 2, kind: 'gun', mode: 'bullet', dmg: 16, rate: 1.4, cost: 2, speed: 300, life: 0.9, style: 'arrow', pierce: 2, knock: 80, pivot: [4, 2], muzzle: 13, recoil: 2 }),
  W({ id: 'firebow', name: 'Огненный лук', desc: 'Стрелы поджигают цель', rarity: 2, kind: 'bow', mode: 'bullet', dmg: 15, rate: 2.2, cost: 1.5, charge: 0.6, speed: 240, life: 1.1, style: 'arrow', pierce: 1, burn: 3, r: 2, pivot: [1, 7], muzzle: 6, recoil: 0, sfx: 'bow' }),
  W({ id: 'icesword', name: 'Ледяной клинок', desc: 'Замораживает всех, кого задел', rarity: 3, kind: 'melee', mode: 'melee', dmg: 20, rate: 2.8, cost: 0, arc: 120, reach: 34, slow: 1.8, knock: 80, pivot: [4, 1], muzzle: 0, sfx: 'swing' }),
  W({ id: 'lavahammer', name: 'Лавовый молот', desc: 'Удар, от которого дрожит весь этаж', rarity: 4, kind: 'melee', mode: 'slam', dmg: 52, rate: 0.7, cost: 0, reach: 46, knock: 230, shake: 6, pivot: [3, 2], muzzle: 0, sfx: 'slam' }),
];

export const WEAPON_BY_ID: Record<string, WeaponDef> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

// оружие, которое продаётся только у Торговки: из сундуков не выпадает
export const SHOP_ONLY_WEAPONS = new Set(['shuriken', 'flail', 'harpoon', 'firebow', 'icesword', 'lavahammer']);

export function rollWeapon(tier: number, floor: number): WeaponDef {
  // tier 0: wooden, 1: silver, 2: gold
  const weights = [0, 0, 0, 0, 0];
  const f = Math.min(floor, 8);
  weights[0] = Math.max(0, 40 - tier * 22 - f * 3);
  weights[1] = 34 - tier * 6 + f;
  weights[2] = 14 + tier * 12 + f * 2;
  weights[3] = 4 + tier * 9 + f * 2;
  weights[4] = tier === 0 ? 0.5 : 1 + tier * 4 + f;
  const sum = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * sum;
  let rar = 0;
  for (let i = 0; i < 5; i++) {
    r -= weights[i];
    if (r <= 0) { rar = i; break; }
  }
  const pool = WEAPONS.filter((w) => w.rarity === rar && w.id !== 'pistol' && !SHOP_ONLY_WEAPONS.has(w.id));
  return pool[Math.floor(Math.random() * pool.length)];
}

export interface WeaponInst { def: WeaponDef; cd: number }
export const mkWeapon = (id: string): WeaponInst => ({ def: WEAPON_BY_ID[id], cd: 0 });
