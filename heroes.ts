import type { HeroDef, Player } from './types';

export const HEROES: HeroDef[] = [
  { id: 'knight', name: 'Варг', title: 'Страж', desc: 'Крепкий воин в тяжёлой броне. Начинает с пистолетом и мечом.', skillName: 'Двойной огонь', skillDesc: 'На 8 сек стреляет из обоих видов оружия сразу', skillCd: 14, hp: 7, armor: 5, energy: 200, speed: 78, weapons: ['pistol', 'sword'], color: '#92a3c2' },
  { id: 'rogue', name: 'Тень', title: 'Разбойница', desc: 'Быстрая и опасная. Живёт на грани.', skillName: 'Рывок', skillDesc: 'Неуязвимый рывок, затем 4 сек +35% урона и +25% крит.', skillCd: 5, hp: 5, armor: 5, energy: 180, speed: 94, weapons: ['pistol', 'dagger'], color: '#3c8657' },
  { id: 'wizard', name: 'Мирра', title: 'Чародейка', desc: 'Хрупкая, но с огромным запасом маны.', skillName: 'Арканная волна', skillDesc: 'Волна магии калечит, замораживает и стирает снаряды', skillCd: 10, hp: 4, armor: 4, energy: 280, speed: 80, weapons: ['staff', 'pistol'], color: '#8a66d8' },
  { id: 'engineer', name: 'Болт', title: 'Инженер', desc: 'Робот-механик. Скорострельный и находчивый.', skillName: 'Авто-турель', skillDesc: 'Ставит турель на 10 сек, она сама стреляет по врагам', skillCd: 12, hp: 6, armor: 4, energy: 220, speed: 80, weapons: ['smg', 'wrench'], color: '#ff9a2e' },
];

export interface Perk { id: string; name: string; desc: string; icon: string; apply: (p: Player) => void }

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
