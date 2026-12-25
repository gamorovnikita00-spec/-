import type { HeroDef, Player } from './types';

export const HEROES: HeroDef[] = [
  { id: 'knight', name: 'Варг', title: 'Страж', desc: 'Крепкий воин в тяжёлой броне. Начинает с пистолетом и мечом.', skillName: 'Двойной огонь', skillDesc: 'На 8 сек стреляет из обоих видов оружия сразу', skillCd: 14, hp: 7, armor: 5, energy: 200, speed: 78, weapons: ['pistol', 'sword'], color: '#92a3c2', rarity: 'common', source: 'free' },
  { id: 'rogue', name: 'Тень', title: 'Разбойница', desc: 'Быстрая и опасная. Живёт на грани.', skillName: 'Рывок', skillDesc: 'Неуязвимый рывок, затем 4 сек +35% урона и +25% крит.', skillCd: 5, hp: 5, armor: 5, energy: 180, speed: 94, weapons: ['pistol', 'dagger'], color: '#3c8657', rarity: 'common', source: 'chest' },
  { id: 'wizard', name: 'Мирра', title: 'Чародейка', desc: 'Хрупкая, но с огромным запасом маны.', skillName: 'Арканная волна', skillDesc: 'Волна магии калечит, замораживает и стирает снаряды', skillCd: 10, hp: 4, armor: 4, energy: 280, speed: 80, weapons: ['staff', 'pistol'], color: '#8a66d8', rarity: 'rare', source: 'chest' },
  { id: 'engineer', name: 'Болт', title: 'Инженер', desc: 'Робот-механик. Скорострельный и находчивый.', skillName: 'Авто-турель', skillDesc: 'Ставит турель на 10 сек, она сама стреляет по врагам', skillCd: 12, hp: 6, armor: 4, energy: 220, speed: 80, weapons: ['smg', 'wrench'], color: '#ff9a2e', rarity: 'common', source: 'chest' },
  { id: 'paladin', name: 'Ратмир', title: 'Паладин', desc: 'Священный защитник. Медленный, но почти не падает.', skillName: 'Священный щит', skillDesc: 'Неуязвимость 2.5 с и +1 сердце', skillCd: 16, hp: 8, armor: 6, energy: 160, speed: 70, weapons: ['wrench', 'pistol'], color: '#ffd23f', price: 300, rarity: 'rare', source: 'shop' },
  { id: 'hunter', name: 'Лис', title: 'Охотник', desc: 'Быстрый стрелок. Лук и кинжал — его ремесло.', skillName: 'Охотничий азарт', skillDesc: '8 сек: +35% урона, +25% крит и +20% скорости', skillCd: 12, hp: 5, armor: 4, energy: 240, speed: 92, weapons: ['bow', 'dagger'], color: '#b07a4a', price: 450, rarity: 'epic', source: 'shop' },
  { id: 'berserker', name: 'Грим', title: 'Берсерк', desc: 'Ярость важнее брони. Бьёт сильно и часто рискует.', skillName: 'Ярость', skillDesc: '6 сек: урон x1.6', skillCd: 15, hp: 6, armor: 3, energy: 150, speed: 84, weapons: ['wrench', 'revolver'], color: '#c0392b', rarity: 'epic', source: 'chest' },
  { id: 'raven', name: 'Ворон', title: 'Лазутчик', desc: 'Лёгкий стрелок. Бьёт быстро и без промаха.', skillName: 'Вороний рой', skillDesc: '6 сек: скорострельность x1.8', skillCd: 16, hp: 5, armor: 3, energy: 220, speed: 90, weapons: ['smg', 'shuriken'], color: '#4a6fa5', rarity: 'epic', source: 'chest' },
  { id: 'thunder', name: 'Грон', title: 'Громовержец', desc: 'Тяжёлый маг бури. Призывает молнии на врагов.', skillName: 'Гроза', skillDesc: 'Молния бьёт по 5 случайным врагам комнаты', skillCd: 13, hp: 6, armor: 4, energy: 200, speed: 80, weapons: ['tesla', 'staff'], color: '#7fd3ff', rarity: 'mythic', source: 'chest' },
  { id: 'aurel', name: 'Аврелия', title: 'Хранительница времени', desc: 'Спокойная и точная. Может остановить бой на несколько секунд.', skillName: 'Остановка времени', skillDesc: '4 сек: враги рядом замедлены, 2 сек неуязвимости', skillCd: 20, hp: 6, armor: 5, energy: 260, speed: 82, weapons: ['frost', 'icesword'], color: '#ffd966', rarity: 'legendary', source: 'chest' },
];

export interface Perk { id: string; name: string; desc: string; icon: string; apply: (p: Player) => void; weapon?: boolean }

// баффы оружия: выбираются после победы над боссом, меняют все выпущенные пули (оружие с обычными пулями)
export const WEAPON_BUFFS: Perk[] = [
  { id: 'ricochet', name: 'Рикошет', desc: 'Пули отскакивают от стен: +2 отскока', icon: '↩️', weapon: true, apply: (p) => { p.mods.bounce += 2; } },
  { id: 'freeze', name: 'Заморозка', desc: 'Попадание замедляет врага на 1.5 с', icon: '🧊', weapon: true, apply: (p) => { p.mods.slow = 1.5; } },
  { id: 'ignite', name: 'Поджог', desc: 'Пули поджигают врагов: +2.5 урона от огня', icon: '🔥', weapon: true, apply: (p) => { p.mods.burn += 2.5; } },
  { id: 'seek', name: 'Самонаведение', desc: 'Пули слегка поворачивают к ближайшему врагу', icon: '🎯', weapon: true, apply: (p) => { p.mods.homing += 4; } },
  { id: 'boom', name: 'Взрывные пули', desc: 'Каждая пуля взрывается в области', icon: '💥', weapon: true, apply: (p) => { p.mods.blast += 22; } },
  { id: 'heavy', name: 'Тяжёлые пули', desc: '+25% урона от пуль', icon: '🔨', weapon: true, apply: (p) => { p.mods.wdmg *= 1.25; } },
];

export const PERKS: Perk[] = [
  { id: 'dmg', name: 'Мощь', desc: '+20% к урону', icon: '⚔️', apply: (p) => { p.mods.dmg *= 1.2; } },
  { id: 'rate', name: 'Горячие стволы', desc: '+15% к скорострельности', icon: '🔥', apply: (p) => { p.mods.rate *= 1.15; } },
  { id: 'hp', name: 'Закалка', desc: '+2 макс. здоровья и полное лечение', icon: '❤️', apply: (p) => { p.maxHp += 2; p.hp = p.maxHp; } },
  { id: 'energy', name: 'Резервуар', desc: '+80 макс. энергии', icon: '🔋', apply: (p) => { p.maxEnergy += 80; p.energy = p.maxEnergy; } },
  { id: 'speed', name: 'Лёгкие ноги', desc: '+12% к скорости бега', icon: '👟', apply: (p) => { p.mods.speed *= 1.12; } },
  { id: 'crit', name: 'Меткий глаз', desc: '+12% шанс крита', icon: '🎯', apply: (p) => { p.mods.crit += 0.12; } },
  { id: 'armor', name: 'Тяжёлая броня', desc: '+2 брони, она восстанавливается быстрее', icon: '🛡️', apply: (p) => { p.maxArmor += 2; p.armor = p.maxArmor; p.mods.armorRegen *= 1.3; } },
  { id: 'vamp', name: 'Жажда крови', desc: '8% шанс исцеления при убийстве', icon: '🩸', apply: (p) => { p.mods.vamp += 0.08; } },
  { id: 'pierce', name: 'Бронебойные', desc: 'Снаряды пробивают +1 врага', icon: '🏹', apply: (p) => { p.mods.pierce += 1; } },
  { id: 'magnet', name: 'Магнит', desc: 'Радиус сбора добычи x2', icon: '🧲', apply: (p) => { p.mods.magnet *= 2; } },
];
