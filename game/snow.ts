// Снег: падающие снежинки. Позиции считаются по времени, без состояния между кадрами,
// поэтому одинаковое время даёт одинаковую картинку (удобно для тестов).

export interface Flake { x: number; y: number; r: number; a: number }

export function snowflakes(t: number, w: number, h: number, count: number): Flake[] {
  const out: Flake[] = [];
  for (let i = 0; i < count; i++) {
    const seed = ((i * 9301 + 49297) % 233280) / 233280; // 0..1, у каждой снежинки свой
    const speed = 6 + seed * 10;                          // падает быстрее или медленнее
    const y = ((seed * h * 7 + t * speed) % (h + 8) + (h + 8)) % (h + 8) - 4;
    const drift = Math.sin(t * 0.8 + i) * 5;               // покачивание из стороны в сторону
    const x = (((seed * w * 3.7 + drift + t * (2 + seed * 3)) % w) + w) % w;
    out.push({ x, y, r: seed > 0.7 ? 2 : 1, a: 0.45 + seed * 0.4 });
  }
  return out;
}

export function drawSnow(ctx: CanvasRenderingContext2D, t: number, w: number, h: number, count: number) {
  ctx.save();
  for (const f of snowflakes(t, w, h, count)) {
    ctx.fillStyle = `rgba(240,246,255,${f.a.toFixed(2)})`;
    ctx.fillRect(Math.round(f.x), Math.round(f.y), f.r, f.r);
  }
  ctx.restore();
}
