// Пиксельные иконки валюты: монета 🪙 и искра 🔶 (рисуются SVG-квадратиками 8×8, как спрайты игры).
import type { CSSProperties } from 'react';

const COIN = [
  '..kkkk..',
  '.kYYyyk.',
  'kYyyyyDk',
  'kYyyyyDk',
  'kyyyyyDk',
  'kyyyyDDk',
  '.kDDDDk.',
  '..kkkk..',
];
const COIN_PAL: Record<string, string> = { k: '#4a3208', Y: '#fff2a8', y: '#ffd23f', D: '#b5831a' };

const SPARK = [
  '...kk...',
  '..kwOk..',
  '.kwOOok.',
  'kwOOoook',
  'kOooooOk',
  '.kOooOk.',
  '..kOOk..',
  '...kk...',
];
const SPARK_PAL: Record<string, string> = { k: '#5a2a08', w: '#fff4c2', O: '#ffd23f', o: '#ff7a2a' };

function Pix({ rows, pal, size, label, style }: { rows: string[]; pal: Record<string, string>; size: number; label: string; style?: CSSProperties }) {
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="0 0 8 8"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      style={{ display: 'inline-block', verticalAlign: '-0.15em', imageRendering: 'pixelated', ...style }}
    >
      {rows.map((row, y) =>
        row.split('').map((ch, x) =>
          pal[ch] ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={pal[ch]} /> : null,
        ),
      )}
    </svg>
  );
}

export function CoinIcon({ size = 12, spin = false }: { size?: number; spin?: boolean }) {
  return <Pix rows={COIN} pal={COIN_PAL} size={size} label="монеты" style={spin ? { animation: 'coin-spin 2.4s linear infinite' } : undefined} />;
}

export function SparkIcon({ size = 12 }: { size?: number }) {
  return <Pix rows={SPARK} pal={SPARK_PAL} size={size} label="искры" />;
}
