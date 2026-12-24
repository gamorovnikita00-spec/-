// Косметика за 🔶 искры: след героя и трассер пуль. Не влияет на баланс, только внешний вид.
export type CosmeticKind = 'trail' | 'tracer';

export interface Cosmetic {
  id: string;
  kind: CosmeticKind;
  name: string;
  desc: string;
  price: number; // в искрах 🔶
  color: string; // для радужного трассера цвет вычисляется в render.ts
}

export const COSMETICS: Cosmetic[] = [
  { id: 'trail-frost', kind: 'trail', name: 'Ледяной след', desc: 'Голубая пыль за героем', price: 60, color: '#8fe3ff' },
  { id: 'trail-shadow', kind: 'trail', name: 'Теневой след', desc: 'Фиолетовая пыль и призраки рывка', price: 80, color: '#8a66d8' },
  { id: 'trail-gold', kind: 'trail', name: 'Золотой след', desc: 'Золотистые искры при ходьбе', price: 100, color: '#ffd23f' },
  { id: 'tracer-fire', kind: 'tracer', name: 'Огненный трассер', desc: 'Пули оставляют огненный хвост', price: 90, color: '#ff7a2a' },
  { id: 'tracer-ice', kind: 'tracer', name: 'Ледяной трассер', desc: 'Пули оставляют ледяной хвост', price: 90, color: '#9fe9ff' },
  { id: 'tracer-rainbow', kind: 'tracer', name: 'Радужный трассер', desc: 'Пули тянут за собой радугу', price: 200, color: 'rainbow' },
];

export const COSMETIC_BY_ID: Record<string, Cosmetic> = COSMETICS.reduce<Record<string, Cosmetic>>((acc, c) => { acc[c.id] = c; return acc; }, {});
