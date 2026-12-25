// Редкости персонажей и правила сундуков. Шансы и цены — здесь, чтобы их было легко менять.
import { HEROES } from './heroes';
import type { HeroDef, Rarity } from './types';

export interface RarityDef { id: Rarity; name: string; color: string; weight: number; dupe: number }

// weight — шанс выпадения редкости из сундука (сумма 100), dupe — монеты 🪙 за повтор уже открытого бойца
export const RARITIES: RarityDef[] = [
  { id: 'common', name: 'Обычный', color: '#b8c0cc', weight: 45, dupe: 40 },
  { id: 'rare', name: 'Редкий', color: '#5aa7ff', weight: 28, dupe: 80 },
  { id: 'epic', name: 'Эпический', color: '#b66cff', weight: 16, dupe: 150 },
  { id: 'mythic', name: 'Мифический', color: '#ff5a8a', weight: 8, dupe: 250 },
  { id: 'legendary', name: 'Легендарный', color: '#ffc83d', weight: 3, dupe: 400 },
];

export const RARITY_BY_ID: Record<Rarity, RarityDef> = Object.fromEntries(RARITIES.map((r) => [r.id, r])) as Record<Rarity, RarityDef>;

export const CHEST_PRICE = 300; // цена сундука в 🪙

// В сундуке может выпасть любой боец, кроме стартового
export const CHEST_POOL: HeroDef[] = HEROES.filter((h) => h.source !== 'free');

// Выбор бойца из сундука: сначала редкость по весам, потом равновероятно внутри неё.
// Редкости без бойцов пропускаются, веса пересчитываются.
export function rollChestHero(pool: HeroDef[], rnd: () => number = Math.random): { hero: HeroDef; rarity: Rarity } | null {
  const rar = RARITIES.filter((r) => pool.some((h) => h.rarity === r.id));
  if (!rar.length) return null;
  const total = rar.reduce((s, r) => s + r.weight, 0);
  let x = rnd() * total;
  let pick = rar[rar.length - 1];
  for (const r of rar) {
    if (x < r.weight) { pick = r; break; }
    x -= r.weight;
  }
  const list = pool.filter((h) => h.rarity === pick.id);
  const hero = list[Math.min(list.length - 1, Math.floor(rnd() * list.length))];
  return { hero, rarity: pick.id };
}
