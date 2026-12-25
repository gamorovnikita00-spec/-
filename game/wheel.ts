// Колесо фортуны в лобби: одно бесплатное вращение в час. Призы — только монеты 🪙.
export const WHEEL_COOLDOWN_MS = 60 * 60 * 1000;

// coins — приз, weight — шанс (сумма 100). Порядок совпадает с сегментами на колесе.
export const WHEEL_PRIZES: { coins: number; weight: number }[] = [
  { coins: 10, weight: 30 },
  { coins: 25, weight: 25 },
  { coins: 50, weight: 18 },
  { coins: 75, weight: 12 },
  { coins: 100, weight: 8 },
  { coins: 150, weight: 5 },
  { coins: 300, weight: 2 },
];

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
  return min <= 1 ? 'меньше минуты' : `${min} мин`;
}
