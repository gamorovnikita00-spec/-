import type { EnemyDef } from './types';

const D = (d: EnemyDef): EnemyDef => d;

export const ENEMIES: Record<string, EnemyDef> = {
  goblin: D({ id: 'goblin', name: 'Гоблин', hp: 16, speed: 52, r: 5, sprite: 'e_goblin', ai: 'chaser', contact: 1, minFloor: 1, weight: 10, cost: 1, coins: [1, 2], held: 'w_club' }),
  archer: D({ id: 'archer', name: 'Гоблин-лучник', hp: 11, speed: 42, r: 5, sprite: 'e_archer', ai: 'archer', contact: 1, minFloor: 1, weight: 8, cost: 1.2, coins: [1, 2], held: 'w_bow' }),
  slime: D({ id: 'slime', name: 'Слизень', hp: 24, speed: 62, r: 6, sprite: 'e_slime', ai: 'slime', contact: 1, minFloor: 1, weight: 8, cost: 1.3, coins: [1, 2] }),
  slimeS: D({ id: 'slimeS', name: 'Слизнёнок', hp: 7, speed: 70, r: 4, sprite: 'e_slime', ai: 'slime', contact: 1, minFloor: 99, weight: 0, cost: 0.4, coins: [0, 1], scale: 0.66 }),
  bat: D({ id: 'bat', name: 'Летучая мышь', hp: 9, speed: 78, r: 4, sprite: 'e_bat', ai: 'bat', contact: 1, minFloor: 1, weight: 6, cost: 0.9, coins: [0, 1], fly: true }),
  skeleton: D({ id: 'skeleton', name: 'Скелет', hp: 24, speed: 40, r: 5, sprite: 'e_skeleton', ai: 'skeleton', contact: 1, minFloor: 2, weight: 8, cost: 1.6, coins: [1, 3], held: 'w_bone' }),
  bomber: D({ id: 'bomber', name: 'Бомбер', hp: 11, speed: 76, r: 5, sprite: 'e_bomber', ai: 'bomber', contact: 0, minFloor: 2, weight: 5, cost: 1.1, coins: [1, 2] }),
  boar: D({ id: 'boar', name: 'Кабан', hp: 34, speed: 44, r: 6, sprite: 'e_boar', ai: 'boar', contact: 1, minFloor: 2, weight: 6, cost: 1.7, coins: [1, 3] }),
  mage: D({ id: 'mage', name: 'Культист', hp: 18, speed: 36, r: 5, sprite: 'e_mage', ai: 'mage', contact: 1, minFloor: 3, weight: 6, cost: 2.1, coins: [2, 3], held: 'w_staff' }),
  turret: D({ id: 'turret', name: 'Турель', hp: 36, speed: 0, r: 6, sprite: 'e_turret', ai: 'turret', contact: 0, minFloor: 3, weight: 3, cost: 1.6, coins: [1, 2], immovable: true }),
  ogre: D({ id: 'ogre', name: 'Огр', hp: 110, speed: 34, r: 8, sprite: 'e_ogre', ai: 'ogre', contact: 2, minFloor: 3, weight: 3, cost: 4.2, coins: [4, 7] }),
  slimeKing: D({ id: 'slimeKing', name: 'Король слизней', hp: 560, speed: 26, r: 13, sprite: 'e_slimeKing', ai: 'slimeKing', contact: 1, minFloor: 99, weight: 0, cost: 0, coins: [20, 30], boss: true }),
  lich: D({ id: 'lich', name: 'Лич-король', hp: 520, speed: 30, r: 10, sprite: 'e_lich', ai: 'lich', contact: 1, minFloor: 99, weight: 0, cost: 0, coins: [20, 30], boss: true, fly: true }),
};

export const SPAWNABLE = Object.values(ENEMIES).filter((e) => e.weight > 0);
