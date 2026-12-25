import { COMPANION_SPRITES, ENEMY_SPRITES, HERO_SPRITES, NPC_SPRITES, PROP_SPRITES, WEAPON_SPRITES, firstVisibleRow, raster, type SpriteSrc } from './spriteData';
import type { Level } from './level';

export const T = 16;

export interface Spr {
  frames: HTMLCanvasElement[];
  flash: HTMLCanvasElement[];
  w: number;
  h: number;
  pad: number;
  headY: number; // первая строка с видимым пикселем (пустые строки сверху не считаются)
}

export const SPR: Record<string, Spr> = {};

function mk(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function build(src: SpriteSrc): Spr {
  const frames: HTMLCanvasElement[] = [];
  const flash: HTMLCanvasElement[] = [];
  let w = 0;
  let h = 0;
  let headY = Infinity;
  for (let i = 0; i < src.frames.length; i++) {
    const r = raster(src, i);
    w = r.w;
    h = r.h;
    // первая строка с непрозрачным пикселем: по ней ставим шапку на макушку
    headY = Math.min(headY, firstVisibleRow(r.px, r.w, r.h));
    const c = mk(r.w, r.h);
    const ctx = c.getContext('2d')!;
    const id = ctx.createImageData(r.w, r.h);
    id.data.set(r.px);
    ctx.putImageData(id, 0, 0);
    frames.push(c);
    const f = mk(r.w, r.h);
    const fx = f.getContext('2d')!;
    fx.drawImage(c, 0, 0);
    fx.globalCompositeOperation = 'source-in';
    fx.fillStyle = '#ffffff';
    fx.fillRect(0, 0, r.w, r.h);
    flash.push(f);
  }
  return { frames, flash, w, h, pad: src.outline === null ? 0 : 1, headY: headY === Infinity ? 0 : headY };
}

let inited = false;
export function initSprites() {
  if (inited) return;
  inited = true;
  for (const [k, v] of Object.entries(HERO_SPRITES)) SPR['h_' + k] = build(v);
  for (const [k, v] of Object.entries(ENEMY_SPRITES)) SPR['e_' + k] = build(v);
  for (const [k, v] of Object.entries(PROP_SPRITES)) SPR['p_' + k] = build(v);
  for (const [k, v] of Object.entries(WEAPON_SPRITES)) SPR['w_' + k] = build(v);
  for (const [k, v] of Object.entries(NPC_SPRITES)) SPR['n_' + k] = build(v);
  for (const [k, v] of Object.entries(COMPANION_SPRITES)) SPR['c_' + k] = build(v);
}

const tintCache = new Map<string, HTMLCanvasElement>();
export function tinted(c: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const key = (c as any)._id || ((c as any)._id = Math.random().toString(36).slice(2));
  const k = key + color;
  let t = tintCache.get(k);
  if (!t) {
    t = mk(c.width, c.height);
    const x = t.getContext('2d')!;
    x.drawImage(c, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    tintCache.set(k, t);
  }
  return t;
}

export function previewURL(key: string, frame = 0): string {
  initSprites();
  const s = SPR[key];
  return s.frames[frame].toDataURL();
}

// ---------------------------------------------------------------- tiles
export interface Theme {
  name: string;
  floorA: string; floorB: string; brickA: string; brickB: string; mortar: string; top: string; rim: string;
  glow: string; bg: string;
}
export const THEMES: Theme[] = [
  { name: 'Подземелье', floorA: '#3f4363', floorB: '#393d5a', brickA: '#646a90', brickB: '#555b80', mortar: '#2b2e46', top: '#1a1c2d', rim: '#343856', glow: '255,190,90', bg: '#0a0a12' },
  { name: 'Ледяные пещеры', floorA: '#5a82a6', floorB: '#527aa0', brickA: '#a4d0ee', brickB: '#86b6da', mortar: '#4a7092', top: '#17263c', rim: '#3a5c84', glow: '150,225,255', bg: '#08101a' },
  { name: 'Магмовые шахты', floorA: '#4d2f33', floorB: '#462a2d', brickA: '#92432f', brickB: '#733426', mortar: '#2c1517', top: '#1d1013', rim: '#3d1e20', glow: '255,120,50', bg: '#120808' },
];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const isFloor = (lv: Level, x: number, y: number) => {
  if (x < 0 || y < 0 || x >= lv.mw || y >= lv.mh) return false;
  const t = lv.tiles[y * lv.mw + x];
  return t === 1 || t === 3;
};
const isWall = (lv: Level, x: number, y: number) => {
  if (x < 0 || y < 0 || x >= lv.mw || y >= lv.mh) return false;
  return lv.tiles[y * lv.mw + x] === 2;
};

export function isFaceTile(lv: Level, x: number, y: number) {
  return isWall(lv, x, y) && isFloor(lv, x, y + 1);
}

export function renderMap(lv: Level, th: Theme): HTMLCanvasElement {
  const c = mk(lv.mw * T, lv.mh * T);
  const ctx = c.getContext('2d')!;
  for (let ty = 0; ty < lv.mh; ty++) {
    for (let tx = 0; tx < lv.mw; tx++) {
      const t = lv.tiles[ty * lv.mw + tx];
      if (t === 0) continue;
      const x = tx * T;
      const y = ty * T;
      const r = rng(tx * 7919 + ty * 104729 + 13);
      if (t === 1 || t === 3) {
        ctx.fillStyle = (tx + ty) & 1 ? th.floorA : th.floorB;
        ctx.fillRect(x, y, T, T);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(x, y + 15, T, 1);
        ctx.fillRect(x + 15, y, 1, T);
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(x, y, T, 1);
        ctx.fillRect(x, y, 1, T);
        for (let k = 0; k < 4; k++) {
          if (r() < 0.55) {
            ctx.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.14)';
            ctx.fillRect(x + 1 + Math.floor(r() * 13), y + 1 + Math.floor(r() * 13), 1 + Math.floor(r() * 2), 1);
          }
        }
        if (r() < 0.07) {
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          let cx = x + 3 + Math.floor(r() * 8);
          let cy = y + 2 + Math.floor(r() * 4);
          for (let k = 0; k < 7; k++) {
            ctx.fillRect(cx, cy, 1, 1);
            cx += r() < 0.5 ? 1 : 0;
            cy += 1;
          }
        }
        if (isWall(lv, tx, ty - 1)) {
          const a = [0.4, 0.26, 0.14, 0.06];
          for (let i = 0; i < 4; i++) {
            ctx.fillStyle = `rgba(0,0,0,${a[i]})`;
            ctx.fillRect(x, y + i, T, 1);
          }
        }
        if (isWall(lv, tx - 1, ty) && !isFaceTile(lv, tx - 1, ty)) {
          ctx.fillStyle = 'rgba(0,0,0,0.2)';
          ctx.fillRect(x, y, 2, T);
        }
      } else if (t === 2) {
        if (isFloor(lv, tx, ty + 1)) {
          // brick face
          ctx.fillStyle = th.mortar;
          ctx.fillRect(x, y, T, T);
          for (let row = 0; row < 4; row++) {
            const off = (row & 1) * 4;
            for (let bx = -8; bx < T; bx += 8) {
              const px = x + bx + off;
              const x0 = Math.max(px, x);
              const x1 = Math.min(px + 7, x + T);
              if (x1 <= x0) continue;
              ctx.fillStyle = r() < 0.5 ? th.brickA : th.brickB;
              ctx.fillRect(x0, y + row * 4, x1 - x0, 3);
              ctx.fillStyle = 'rgba(255,255,255,0.13)';
              ctx.fillRect(x0, y + row * 4, x1 - x0, 1);
            }
          }
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(x, y + 14, T, 2);
          if (!isWall(lv, tx, ty - 1) || true) {
            ctx.fillStyle = th.rim;
            ctx.fillRect(x, y, T, 1);
          }
          if (r() < 0.12) {
            ctx.fillStyle = 'rgba(70,140,70,0.55)';
            ctx.fillRect(x + Math.floor(r() * 12), y + 3, 2, 1 + Math.floor(r() * 4));
          }
        } else {
          ctx.fillStyle = th.top;
          ctx.fillRect(x, y, T, T);
          ctx.fillStyle = th.rim;
          if (isFloor(lv, tx, ty - 1)) ctx.fillRect(x, y + 11, T, 5);
          if (isFloor(lv, tx - 1, ty)) ctx.fillRect(x + 10, y, 6, T);
          if (isFloor(lv, tx + 1, ty)) ctx.fillRect(x, y, 6, T);
          if (r() < 0.2) {
            ctx.fillStyle = 'rgba(255,255,255,0.04)';
            ctx.fillRect(x + Math.floor(r() * 14), y + Math.floor(r() * 14), 2, 1);
          }
        }
      }
    }
  }
  return c;
}

export function paintDecal(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, size: number, n = 6) {
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * size;
    const s = 1 + Math.floor(Math.random() * 3);
    ctx.fillRect(Math.floor(x + Math.cos(a) * d), Math.floor(y + Math.sin(a) * d), s, s);
  }
}
