// Общие UI-кусочки: пиксельный спрайт, оверлей, полоска характеристики
import { useMemo, useState } from 'react';
import { previewURL } from './game/sprites';

export function Sprite({ id, size = 4, frame = 0, className = '' }: { id: string; size?: number; frame?: number; className?: string }) {
  const url = useMemo(() => previewURL(id, frame), [id, frame]);
  const [dim, setDim] = useState({ w: 0, h: 0 });
  return (
    <img
      src={url}
      alt=""
      draggable={false}
      onLoad={(e) => setDim({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
      className={`pixelated ${className}`}
      style={{ width: dim.w * size || undefined, height: dim.h * size || undefined }}
    />
  );
}

export function Overlay({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <div className={`absolute inset-0 z-20 flex items-center justify-center ${dark ? 'bg-black/70' : 'bg-black/55'}`} style={{ cursor: 'default' }}>
      {children}
    </div>
  );
}

export function Stat({ label, v, max, color }: { label: string; v: number; max: number; color: string }) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <div className="w-20 text-[8px] text-slate-400">{label}</div>
      <div className="h-3 flex-1 border-2 border-black bg-black/50">
        <div style={{ width: `${Math.min(100, (v / max) * 100)}%`, background: color }} className="h-full" />
      </div>
      <div className="w-8 text-right text-[8px] text-slate-300">{v}</div>
    </div>
  );
}

// Снег для меню и лобби: CSS-анимация, снежинки не перехватывают клики.
// Позиции и скорости детерминированные (по номеру), поэтому при перерисовке ничего не прыгает.
const SNOW_FLAKES = Array.from({ length: 42 }, (_, i) => {
  const a = ((i * 9301 + 49297) % 233280) / 233280;
  return { left: Math.round(a * 1000) / 10, size: a > 0.7 ? 4 : 3, dur: 9 + a * 12, delay: -(a * 20), drift: (a - 0.5) * 60 };
});

export function Snow() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[2] overflow-hidden">
      <style>{`@keyframes snow-fall { from { transform: translate(0, -10vh); } to { transform: translate(var(--drift), 110vh); } }`}</style>
      {SNOW_FLAKES.map((f, i) => (
        <span key={i} className="absolute top-0 rounded-full bg-[#f0f6ff]"
          style={{
            left: `${f.left}%`, width: f.size, height: f.size, opacity: 0.6,
            ['--drift' as string]: `${f.drift}px`,
            animation: `snow-fall ${f.dur}s linear ${f.delay}s infinite`,
          }} />
      ))}
    </div>
  );
}
