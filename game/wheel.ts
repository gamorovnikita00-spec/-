import { t } from './i18n';
// Колесо фортуны в лобби: одно бесплатное вращение в час. Призы — монеты 🪙 или искры 🔶.
export const WHEEL_COOLDOWN_MS = 60 * 60 * 1000;

export interface WheelPrize { kind: 'coins' | 'sparks'; amount: number; weight: number }

// weight — шанс (сумма 100). Порядок совпадает с сегментами на колесе.
export const WHEEL_PRIZES: WheelPrize[] = [
  { kind: 'coins', amount: 10, weight: 25 },
  { kind: 'coins', amount: 25, weight: 20 },
  { kind: 'coins', amount: 50, weight: 15 },
  { kind: 'coins', amount: 100, weight: 8 },
  { kind: 'sparks', amount: 5, weight: 15 },
  { kind: 'sparks', amount: 10, weight: 10 },
  { kind: 'sparks', amount: 25, weight: 5 },
  { kind: 'sparks', amount: 50, weight: 2 },
];

export function prizeLabel(p: WheelPrize): string {
  return `${p.amount} ${p.kind === 'coins' ? '🪙' : '🔶'}`;
}

export function rollWheel(rnd: () => number = Math.random): number {
  const total = WHEEL_PRIZES.reduce((s, p) => s + p.weight, 0);
  let x = rnd() * total;
  for (let i = 0; i < WHEEL_PRIZES.length; i++) {
    if (x < WHEEL_PRIZES[i].weight) return i;
    x -= WHEEL_PRIZES[i].weight;
  }
  return WHEEL_PRIZES.length - 1;
}

// Сколько миллисекунд до следующего бесплатного вращения (0 — уже можно). last = 0 — ещё ни разу не крутили.
export function wheelReadyIn(last: number, now: number): number {
  return Math.max(0, last + WHEEL_COOLDOWN_MS - now);
}

export function formatWait(ms: number): string {
  const min = Math.ceil(ms / 60000);
  return min <= 1 ? t('меньше минуты') : t('{n} мин', { n: min });
}
