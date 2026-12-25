import { COSMETIC_BY_ID } from './cosmetics';
import type { Game } from './engine';
import { SPR, T, THEMES, tinted, type Spr } from './sprites';
import { WEAPON_BY_ID, RARITY_COLORS } from './weapons';
import type { Bullet, Enemy } from './types';
import { muted } from './audio';
import { drawSnow } from './snow';
import { getSettings } from './settings';
import { t as tr } from './i18n';

const fpsAcc = { t: 0, n: 0, v: 0 };

const FONT = '"Press Start 2P", "Courier New", monospace';

// ------------------------------------------------------------------ helpers
const glowCache = new Map<string, HTMLCanvasElement>();
function glowSprite(rgb: string): HTMLCanvasElement {
  let c = glowCache.get(rgb);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgba(${rgb},0.9)`);
    g.addColorStop(0.4, `rgba(${rgb},0.35)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    glowCache.set(rgb, c);
  }
  return c;
}
function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = a;
  ctx.drawImage(glowSprite(rgb), x - r, y - r, r * 2, r * 2);
  ctx.restore();
}
function hexRgb(h: string) {
  const n = parseInt(h.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}
function fillCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  cx = Math.round(cx); cy = Math.round(cy);
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.floor(Math.sqrt(r * r - dy * dy + 0.5));
    ctx.fillRect(cx - w, cy + dy, w * 2 + 1, 1);
  }
}
function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, k = 1) {
  if (k <= 0.02) return;
  w *= 0.6 + 0.4 * k; // тень сжимается при падении
  ctx.fillStyle = `rgba(0,0,0,${(0.28 * k).toFixed(3)})`;
  x = Math.round(x); y = Math.round(y);
  ctx.fillRect(x - w / 2 + 1, y - 1, w - 2, 1);
  ctx.fillRect(x - w / 2, y, w, 2);
  ctx.fillRect(x - w / 2 + 1, y + 2, w - 2, 1);
}
function drawSpr(ctx: CanvasRenderingContext2D, s: Spr, frame: number, cx: number, bottom: number, o: { flip?: boolean; alpha?: number; flash?: boolean; sx?: number; sy?: number; tint?: string } = {}) {
  const f = Math.min(frame, s.frames.length - 1);
  let c = o.flash ? s.flash[f] : s.frames[f];
  if (o.tint) c = tinted(s.frames[f], o.tint);
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(bottom));
  if (o.flip) ctx.scale(-1, 1);
  if (o.sx !== undefined || o.sy !== undefined) ctx.scale(o.sx ?? 1, o.sy ?? 1);
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  ctx.drawImage(c, -s.w / 2, -s.h + s.pad);
  ctx.restore();
}
// падающий метеорит финального босса: летит сверху к метке на полу, тень растёт
function drawMeteor(ctx: CanvasRenderingContext2D, m: { x: number; y: number; t: number; max?: number }) {
  const s = SPR.p_meteor;
  if (!s) return;
  const max = m.max ?? 1;
  const p = Math.min(1, Math.max(0, 1 - m.t / max)); // 0 — метка, 1 — удар
  const fall = (1 - p) * (1 - p) * 180;
  shadow(ctx, m.x, m.y, 8 + 8 * p, 0.25 + 0.75 * p);
  drawSpr(ctx, s, 0, m.x, m.y - fall + 5, { alpha: 0.5 + 0.5 * p });
}
function drawWeapon(ctx: CanvasRenderingContext2D, key: string, x: number, y: number, ang: number, pivot: [number, number], opts: { flash?: boolean; scale?: number; tint?: string } = {}) {
  const s = SPR['w_' + key];
  if (!s) return;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(ang);
  if (Math.cos(ang) < 0) ctx.scale(1, -1);
  if (opts.scale) ctx.scale(opts.scale, opts.scale);
  let c = opts.flash ? s.flash[0] : s.frames[0];
  if (opts.tint) c = tinted(s.frames[0], opts.tint);
  ctx.drawImage(c, -(pivot[0] + s.pad), -(pivot[1] + s.pad));
  ctx.restore();
}

// ------------------------------------------------------------------ dynamic lighting
let darkCv: HTMLCanvasElement | null = null;
function getDarkCv(w: number, h: number) {
  if (!darkCv) darkCv = document.createElement('canvas');
  if (darkCv.width !== w || darkCv.height !== h) { darkCv.width = w; darkCv.height = h; }
  return darkCv;
}
const DARKNESS = [0.52, 0.46, 0.58];

// ------------------------------------------------------------------ world
function tracerRgb(id: string | null): string {
  if (id === 'tracer-fire') return '255,122,42';
  if (id === 'tracer-ice') return '159,233,255';
  return '255,255,255';
}

function tracerColor(id: string, age: number, i: number): string {
  // радужный: цвет меняется со временем полёта и вдоль хвоста
  if (id === 'tracer-rainbow') return `hsl(${Math.floor((age * 720 + i * 40) % 360)} 100% 65%)`;
  return COSMETIC_BY_ID[id]?.color ?? '#ffffff';
}

export function drawGame(g: Game) {
  const ctx = g.ctx;
  const W = g.W; const H = g.H;
  const lv = g.level;
  const th = THEMES[lv.theme];
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = th.bg;
  ctx.fillRect(0, 0, W, H);
  let sx = 0; let sy = 0;
  if (g.shakePow > 0.3) {
    // smooth-ish shake: low-frequency noise instead of per-frame white noise
    const a = g.shakePow * 1.25;
    sx = (Math.sin(g.time * 71) * 0.6 + Math.sin(g.time * 133 + 1.7) * 0.4) * a;
    sy = (Math.sin(g.time * 89 + 0.6) * 0.6 + Math.sin(g.time * 151 + 2.9) * 0.4) * a;
  }
  const camX = Math.round(g.cam.x - W / 2 + sx);
  const camY = Math.round(g.cam.y - H / 2 + sy);
  ctx.save();
  ctx.translate(-camX, -camY);
  // кат-сцена: наезд камеры к центру экрана
  const zoom = g.cut ? g.cut.zoom : 1;
  if (zoom !== 1) { const ox = camX + W / 2; const oy = camY + H / 2; ctx.translate(ox, oy); ctx.scale(zoom, zoom); ctx.translate(-ox, -oy); }

  // map
  const x0 = Math.max(0, camX); const y0 = Math.max(0, camY);
  const x1 = Math.min(g.mapCv.width, camX + W); const y1 = Math.min(g.mapCv.height, camY + H);
  if (x1 > x0 && y1 > y0) ctx.drawImage(g.mapCv, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);

  const vis = (x: number, y: number, m = 24) => x > camX - m && x < camX + W + m && y > camY - m && y < camY + H + m;

  // torches
  for (const t of lv.torches) {
    const x = t.x * T + 8; const y = t.y * T + 8;
    if (!vis(x, y, 40)) continue;
    ctx.fillStyle = '#2a1c10'; ctx.fillRect(x - 1, y - 1, 2, 6);
    ctx.fillStyle = '#6a6a7a'; ctx.fillRect(x - 3, y - 3, 6, 2);
    const fl = Math.sin(g.time * 14 + t.x * 3) * 0.5 + 0.5;
    ctx.fillStyle = '#ff9a2a'; ctx.fillRect(x - 1, y - 6 - Math.round(fl), 3, 3 + Math.round(fl));
    ctx.fillStyle = '#ffe36b'; ctx.fillRect(x, y - 5, 1, 2);
    glow(ctx, x, y + 8, 40 + fl * 4, th.glow, 0.28);
  }

  // portal (under entities)
  if (g.portal) drawPortal(g, ctx);

  // doors
  for (const d of lv.doors) {
    if (d.open >= 1) continue;
    for (const t of d.tiles) {
      const x = t.x * T; const y = t.y * T;
      if (!vis(x, y)) continue;
      const hgt = Math.round(16 * (1 - d.open));
      ctx.fillStyle = '#23263a'; ctx.fillRect(x, y, 16, hgt);
      ctx.fillStyle = '#8089ab';
      for (let i = 1; i < 16; i += 4) ctx.fillRect(x + i, y, 2, hgt);
      ctx.fillStyle = '#4b5170'; ctx.fillRect(x, y + Math.max(0, hgt - 2), 16, 2); ctx.fillRect(x, y, 16, 1);
      if (hgt > 8) { ctx.fillStyle = Math.floor(g.time * 4) % 2 ? '#ff4a4a' : '#8a2020'; ctx.fillRect(x + 7, y + 7, 2, 2); }
    }
  }

  // entities, y-sorted
  type Item = { y: number; f: () => void };
  const items: Item[] = [];
  for (const pr of g.props) if (vis(pr.x, pr.y)) items.push({ y: pr.y + 8, f: () => drawProp(ctx, pr) });
  for (const c of g.chests) if (vis(c.x, c.y)) items.push({ y: c.y + 6, f: () => drawChest(ctx, c, g) });
  for (const d of g.drops) if (vis(d.x, d.y)) items.push({ y: d.y, f: () => drawDrop(ctx, d, g) });
  for (const k of g.pickups) if (vis(k.x, k.y)) items.push({ y: k.y, f: () => drawPickup(ctx, k, g) });
  for (const t of g.turrets) items.push({ y: t.y + 4, f: () => drawTurret(ctx, t, g) });
  for (const e of g.enemies) if (vis(e.x, e.y, 40)) items.push({ y: e.y + e.r + (e.def.boss ? 0 : 0), f: () => drawEnemy(ctx, e, g) });
  for (const e of g.enemies) for (const m of e.pend) if (m.kind === 'meteor' && vis(m.x, m.y, 40)) items.push({ y: m.y + 6, f: () => drawMeteor(ctx, m) });
  if (g.state !== 'dead') items.push({ y: g.player.y + 5, f: () => drawPlayer(ctx, g) });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.f();

  // warn lines
  for (const f of g.fxs) {
    if (f.type === 'warnline') {
      ctx.fillStyle = `rgba(255,60,60,${0.25 + 0.2 * Math.sin(g.time * 30)})`;
      for (let s = 10; s < f.len; s += 4) ctx.fillRect(Math.round(f.x + Math.cos(f.ang) * s), Math.round(f.y + Math.sin(f.ang) * s), 2, 2);
    }
  }

  // bullets
  for (const b of g.bullets) if (vis(b.x, b.y, 12)) drawBullet(ctx, b, g);

  // particles
  for (const p of g.parts) {
    const a = Math.max(0, Math.min(1, p.life / p.max));
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    const s = Math.max(1, Math.round(p.size * (p.glow ? a : 0.5 + a * 0.5)));
    if (p.glow) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
      ctx.globalCompositeOperation = 'source-over';
    } else ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
  }
  ctx.globalAlpha = 1;

  // fx
  for (const f of g.fxs) drawFx(ctx, f);

  // bullet glows
  for (const b of g.bullets) {
    if (!vis(b.x, b.y)) continue;
    if (b.style === 'eorb') glow(ctx, b.x, b.y, 9, '255,80,110', 0.55);
    else if (b.style === 'orb') glow(ctx, b.x, b.y, 10, '190,110,255', 0.6);
    else if (b.style === 'fireball') glow(ctx, b.x, b.y, 14, '255,150,50', 0.7);
    else if (b.style === 'fire') glow(ctx, b.x, b.y, 9, '255,120,30', 0.3);
    else if (b.style === 'ice') glow(ctx, b.x, b.y, 8, '150,230,255', 0.5);
    else if (b.style === 'eslime') glow(ctx, b.x, b.y, 8, '120,255,120', 0.4);
    else if (b.style === 'rocket') glow(ctx, b.x, b.y, 12, '255,170,60', 0.6);
    else if (b.style === 'bullet' || b.style === 'heavy' || b.style === 'smg' || b.style === 'rifle') glow(ctx, b.x, b.y, 6, '255,220,120', 0.35);
    else if (b.style === 'ash') glow(ctx, b.x, b.y, 7, '200,190,180', 0.4);
  }

  // трассеры: цветной хвост за своими пулями (косметика)
  for (const b of g.bullets) {
    if (!b.tracer || b.tr.length < 2 || !vis(b.x, b.y)) continue;
    const age = b.maxLife - b.life;
    for (let i = 1; i < b.tr.length; i++) {
      const a = b.tr[i - 1]; const c = b.tr[i];
      const k = i / b.tr.length;
      ctx.strokeStyle = tracerColor(b.tracer, age, i);
      ctx.globalAlpha = 0.35 + 0.65 * k;
      ctx.lineWidth = 2 + 3 * k;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
    }
    glow(ctx, b.x, b.y, 8, tracerRgb(b.tracer), 0.8);
  }
  ctx.globalAlpha = 1;

  // огненные кольца финального босса: язычки пламени по кругу, видно, где жжёт
  for (const r of g.fireRings) {
    if (!vis(r.x, r.y, 40)) continue;
    const fade = Math.min(1, r.t / 0.6);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + g.time * 1.8;
      const flick = 0.5 + 0.5 * Math.sin(g.time * 14 + k * 2.1);
      const x = r.x + Math.cos(a) * 23; const y = r.y + Math.sin(a) * 23;
      ctx.globalAlpha = fade * (0.55 + 0.45 * flick);
      ctx.fillStyle = flick > 0.5 ? '#ffb040' : '#ff5a1a';
      fillCircle(ctx, x, y - 2 - flick * 3, 2.5 + flick);
    }
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  // dynamic lighting: darkness with light holes (torches, player, portal, explosions)
  if (getSettings().lighting) {
    const dc = getDarkCv(W, H);
    const dctx = dc.getContext('2d')!;
    dctx.globalCompositeOperation = 'source-over';
    dctx.clearRect(0, 0, W, H);
    dctx.fillStyle = `rgba(4,4,18,${DARKNESS[lv.theme]})`;
    dctx.fillRect(0, 0, W, H);
    dctx.globalCompositeOperation = 'destination-out';
    const punch = (x: number, y: number, r: number, a: number) => {
      const sx = x - camX; const sy = y - camY;
      if (sx < -r || sy < -r || sx > W + r || sy > H + r) return;
      const gr = dctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      gr.addColorStop(0, `rgba(0,0,0,${a})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = gr;
      dctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    };
    punch(g.player.x, g.player.y, 80, 0.95);
    for (const t of lv.torches) {
      const fl = Math.sin(g.time * 14 + t.x * 3) * 0.5 + 0.5;
      punch(t.x * T + 8, t.y * T + 14, 54 + fl * 6, 0.9);
    }
    if (g.portal) punch(g.portal.x, g.portal.y, 62, 0.95);
    for (const ch of g.chests) if (!ch.open) punch(ch.x, ch.y, 30, 0.8);
    for (const f of g.fxs) if (f.type === 'blast') punch(f.x, f.y, f.r * (1 - f.t / f.max) + 26, 0.9);
    for (const b of g.bullets) {
      if (b.style === 'eorb' || b.style === 'orb' || b.style === 'fireball' || b.style === 'void' || b.style === 'rocket') punch(b.x, b.y, 16, 0.5);
    }
    for (const t of g.turrets) punch(t.x, t.y, 26, 0.6);
    // трассеры своих пуль освещают тьму, иначе хвост почти не виден
    for (const b of g.bullets) {
      if (!b.tracer || !b.friendly) continue;
      punch(b.x, b.y, 24, 0.7);
      if (b.tr.length) punch(b.tr[0].x, b.tr[0].y, 14, 0.4);
    }
    ctx.drawImage(dc, 0, 0);
  }

  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  // kill flash: a brief warm rim around the screen, stronger for bosses
  if (g.killFlash > 0.02) {
    const a = Math.min(0.5, g.killFlash * 0.5);
    const kf = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.72);
    kf.addColorStop(0, 'rgba(255,190,80,0)');
    kf.addColorStop(1, `rgba(255,190,80,${a})`);
    ctx.fillStyle = kf;
    ctx.fillRect(0, 0, W, H);
  }
  if (g.fade > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, g.fade)})`; ctx.fillRect(0, 0, W, H); }

  // снег поверх мира: новогоднее настроение во всех комнатах
  drawSnow(ctx, g.time, W, H, 34);
  drawUI(g, camX, camY);
}

function drawProp(ctx: CanvasRenderingContext2D, pr: import('./types').Prop) {
  const s = SPR['p_' + pr.kind];
  const bottom = pr.y + 8;
  if (pr.kind !== 'pillar') shadow(ctx, pr.x, bottom - 1, 14);
  drawSpr(ctx, s, 0, pr.x, bottom, { flash: pr.flash > 0 });
  if (pr.kind === 'barrel') {
    ctx.fillStyle = 'rgba(255,200,60,0.25)';
  }
}

function drawChest(ctx: CanvasRenderingContext2D, c: import('./types').Chest, g: Game) {
  shadow(ctx, c.x, c.y + 6, 16);
  const s = SPR['p_chest' + c.tier];
  const bounce = c.open && c.t < 0.3 ? -Math.sin((c.t / 0.3) * Math.PI) * 3 : 0;
  drawSpr(ctx, s, c.open ? 1 : 0, c.x, c.y + 7 + bounce);
  if (!c.open) {
    const col = c.tier === 2 ? '255,170,50' : c.tier === 1 ? '150,190,255' : '255,220,150';
    glow(ctx, c.x, c.y, 16 + Math.sin(g.time * 4) * 2, col, 0.35);
    if (Math.random() < 0.05) g.parts.push({ x: c.x + (Math.random() - 0.5) * 12, y: c.y - 2, vx: 0, vy: -14, life: 0.7, max: 0.7, color: '#fff3b0', size: 1, grav: 0, fric: 1, glow: true });
  }
}

function drawDrop(ctx: CanvasRenderingContext2D, d: import('./types').WeaponDrop, g: Game) {
  const col = RARITY_COLORS[d.def.rarity];
  const bob = Math.sin(g.time * 3 + d.x) * 1.5;
  const pop = d.t < 0.4 ? -Math.sin((d.t / 0.4) * Math.PI) * 10 : 0;
  shadow(ctx, d.x, d.y + 5, 12);
  glow(ctx, d.x, d.y, 14 + Math.sin(g.time * 5) * 2, hexRgb(col), 0.55);
  drawWeapon(ctx, d.def.id, d.x - 1, d.y - 2 + bob + pop, -0.35, [d.def.pivot[0] > 4 ? 8 : d.def.pivot[0], d.def.pivot[1]], { scale: 1 });
  if (Math.random() < 0.06 + d.def.rarity * 0.03) g.parts.push({ x: d.x + (Math.random() - 0.5) * 14, y: d.y + (Math.random() - 0.5) * 8, vx: 0, vy: -12, life: 0.6, max: 0.6, color: col, size: 1, grav: 0, fric: 1, glow: true });
}

function drawPickup(ctx: CanvasRenderingContext2D, k: import('./types').Pickup, g: Game) {
  const bob = Math.sin(g.time * 6 + k.x) * 1;
  if (k.type === 'coin') {
    const w = Math.max(1, Math.round(Math.abs(Math.cos(g.time * 8 + k.x)) * 4));
    shadow(ctx, k.x, k.y + 3, 4);
    ctx.fillStyle = '#7a5a10'; ctx.fillRect(Math.round(k.x - w / 2 - 0), Math.round(k.y - 3 + bob), w + 1, 6);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(Math.round(k.x - w / 2), Math.round(k.y - 3 + bob), w, 5);
    if (w > 2) { ctx.fillStyle = '#fff3a0'; ctx.fillRect(Math.round(k.x - w / 2), Math.round(k.y - 3 + bob), 1, 3); }
  } else if (k.type === 'energy') {
    glow(ctx, k.x, k.y, 8, '90,170,255', 0.7);
    ctx.fillStyle = '#2468b8'; fillCircle(ctx, k.x, k.y + bob, 3);
    ctx.fillStyle = '#4aa8ff'; fillCircle(ctx, k.x, k.y + bob, 2);
    ctx.fillStyle = '#e0f4ff'; ctx.fillRect(Math.round(k.x - 1), Math.round(k.y - 1 + bob), 1, 1);
  } else {
    shadow(ctx, k.x, k.y + 5, 8);
    drawSpr(ctx, SPR.p_heart, 0, k.x, k.y + 5 + bob);
    glow(ctx, k.x, k.y, 8, '255,80,100', 0.35);
  }
}

function drawTurret(ctx: CanvasRenderingContext2D, t: import('./types').Turret, g: Game) {
  shadow(ctx, t.x, t.y + 5, 12);
  drawSpr(ctx, SPR.e_turret, 0, t.x, t.y + 7, { tint: undefined });
  ctx.save();
  ctx.translate(Math.round(t.x), Math.round(t.y - 3));
  ctx.rotate(t.aim);
  ctx.fillStyle = '#2a3a52'; ctx.fillRect(0, -2, 9, 4);
  ctx.fillStyle = '#52f0ff'; ctx.fillRect(7, -1, 3, 2);
  ctx.restore();
  glow(ctx, t.x, t.y - 3, 10, '80,240,255', 0.3 + 0.1 * Math.sin(g.time * 10));
  ctx.fillStyle = '#52f0ff'; ctx.fillRect(Math.round(t.x - 6), Math.round(t.y + 9), Math.max(1, Math.round(12 * t.t / 10)), 1);
}

function drawPortal(g: Game, ctx: CanvasRenderingContext2D) {
  const p = g.portal!;
  const t = p.t;
  glow(ctx, p.x, p.y, 38, '120,200,255', 0.7);
  shadow(ctx, p.x, p.y + 12, 26);
  for (let ring = 0; ring < 4; ring++) {
    const r = 12 - ring * 2.6;
    const n = 14 - ring * 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t * (ring % 2 ? -3 : 3) + ring;
      const x = p.x + Math.cos(a) * r * 0.9;
      const y = p.y + Math.sin(a) * r * 1.15;
      ctx.fillStyle = ['#bdf2ff', '#6ab8ff', '#b66cff', '#ffffff'][ring];
      ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
  }
  ctx.fillStyle = '#0a1230'; fillCircle(ctx, p.x, p.y, 3);
  if (Math.random() < 0.3) g.parts.push({ x: p.x + (Math.random() - 0.5) * 20, y: p.y + 12, vx: 0, vy: -30, life: 0.8, max: 0.8, color: '#bdf2ff', size: 1, grav: 0, fric: 0.5, glow: true });
}

// beat походки 0..3 → кадр спрайта. У спрайтов разное число кадров (герои 3 или 4),
// поэтому финальный кадр подбираем тут, а не в движке.
function walkFrame(s: Spr, beat: number, blend: number): number {
  if (blend <= 0.18) return 0;
  const b = ((beat % 4) + 4) % 4;
  if (s.frames.length >= 4) return [1, 3, 2, 3][b];
  if (s.frames.length === 3) return [1, 0, 2, 0][b];
  return 0;
}

function drawCompanion(ctx: CanvasRenderingContext2D, g: Game) {
  const p = g.player;
  const s = SPR['c_' + g.companion];
  if (!s) return;
  const a = g.time * 2.2;
  const x = p.x + Math.cos(a) * 11;
  const y = p.y - 6 + Math.sin(a * 2) * 2;
  if (g.companion === 'wisp') glow(ctx, x, y, 8, '255,210,90', 0.45);
  drawSpr(ctx, s, 0, x, y + s.h / 2, { flip: Math.cos(a) < 0 });
}

function drawPlayer(ctx: CanvasRenderingContext2D, g: Game) {
  const p = g.player;
  const s = SPR['h_' + p.hero.id];
  const dead = g.state === 'dead';
  const bottom = p.y + 8;
  // тень гаснет и сжимается вместе с героем при смерти
  shadow(ctx, p.x, bottom - 1, 12, dead ? 1 - Math.min(1, p.deathT / 1.2) : 1);

  // рывок — полупрозрачные силуэты-призраки позади
  for (const tr of p.trail) {
    const a = Math.max(0, Math.min(1, tr.t / 0.3)) * 0.32;
    drawSpr(ctx, s, 0, tr.x, tr.y + 8, { flip: p.face < 0, alpha: a, tint: g.trailColor ?? '#7be6a0' });
  }

  let sx = p.scaleX; let sy = p.scaleY;
  let bobY = p.bobY;
  let baseAlpha = 1;
  if (dead) {
    const t = Math.min(1, p.deathT / 1.2);
    sy *= 1 - 0.55 * t;     // прижимается к земле
    sx *= 1 + 0.28 * t;     // и растекается в стороны
    bobY += t * 8;          // опускается
    baseAlpha = 1 - t * 0.85; // растворяется
  }

  const flip = p.face < 0;
  const frame = walkFrame(s, p.animFrame, p.walkBlend);
  const aimUp = Math.sin(p.aim) < -0.3;
  const weapon = () => drawHeldWeapons(ctx, g);
  if (aimUp) weapon();
  const blink = p.invuln > 0 && !p.dash && Math.floor(g.time * 20) % 2 === 0;
  const alpha = baseAlpha * (blink ? 0.45 : 1);
  drawSpr(ctx, s, frame, p.x, bottom + bobY, { flip, alpha, flash: p.flash > 0.12, sx, sy });
  if (!aimUp && !dead) weapon();
  // компаньон летает по орбите вокруг героя
  if (g.companion && !dead) drawCompanion(ctx, g);
  // dual / buff indicator
  if (p.dual > 0) glow(ctx, p.x, p.y, 16, '255,200,60', 0.25);
  if (p.buff > 0) glow(ctx, p.x, p.y, 16, '120,255,160', 0.25);
  // заряд оружия
  const w = g.curWeapon();
  if (!dead && w.def.charge > 0 && p.charge > 0) {
    const frac = p.charge / w.def.charge;
    ctx.fillStyle = '#10101a'; ctx.fillRect(Math.round(p.x - 9), Math.round(p.y + 11), 18, 4);
    ctx.fillStyle = frac >= 1 ? '#ffffff' : '#ffc83d'; ctx.fillRect(Math.round(p.x - 8), Math.round(p.y + 12), Math.round(16 * frac), 2);
    if (frac >= 1) glow(ctx, p.x + Math.cos(p.aim) * 14, p.y + Math.sin(p.aim) * 14, 10, '255,255,255', 0.6);
    // draw nocked arrow
    if (w.def.id === 'bow') {
      const pull = 3 + frac * 4;
      ctx.save();
      ctx.translate(p.x, p.y - 1); ctx.rotate(p.aim);
      ctx.fillStyle = '#e8dcc0'; ctx.fillRect(2 - pull + 4, -1, 11, 1);
      ctx.fillStyle = '#c8d0e0'; ctx.fillRect(14 - pull + 4, -1, 2, 1);
      ctx.restore();
    }
  }
}

function drawHeldWeapons(ctx: CanvasRenderingContext2D, g: Game) {
  const p = g.player;
  const draw = (idx: number, side: number) => {
    const wi = p.weapons[idx];
    if (!wi) return;
    const d = wi.def;
    let ang = p.aim;
    let ox = 0; let oy = 0;
    if (p.swing && idx === p.cur && d.mode !== 'bullet') {
      const prog = p.swing.t / p.swing.max;
      if (d.mode === 'thrust') {
        const k = Math.sin(Math.min(1, prog) * Math.PI);
        ox = Math.cos(p.aim) * k * 14; oy = Math.sin(p.aim) * k * 14;
      } else if (d.mode === 'slam') {
        ang = p.aim + (-1.8 + prog * 2.4) * (Math.cos(p.aim) >= 0 ? 1 : -1);
      } else {
        const arc = (p.swing.arc * Math.PI) / 180;
        const dir = p.swing.dir * (Math.cos(p.aim) >= 0 ? 1 : -1);
        ang = p.aim + dir * (-arc / 2 + prog * arc);
      }
    } else if (d.kind === 'melee' && idx === p.cur) {
      ang = p.aim - 0.5 * (Math.cos(p.aim) >= 0 ? 1 : -1);
    }
    const kick = idx === p.cur ? p.kick : 0;
    const hx = p.x + Math.cos(p.aim) * (3 - kick) + side * 0 + ox;
    const hy = p.y + 2 + Math.sin(p.aim) * (2 - kick) + oy - p.bobY;
    drawWeapon(ctx, d.id, hx, hy - 1, ang, d.pivot);
  };
  draw(p.cur, 0);
  if (p.dual > 0 && p.weapons[1 - p.cur]) draw(1 - p.cur, 1);
}

// Новогодняя шапочка: у всех врагов, кроме финального босса и турели (у неё нет головы)
export function wearsSantaHat(defId: string): boolean {
  return defId !== 'finalBoss' && defId !== 'turret';
}

// Y верхнего видимого пикселя спрайта на экране. drawSpr рисует холст с верхом в (-h + pad) от точки ног,
// поэтому строка headY холста лежит на by + (-h + pad + headY) * sy
export function headTopY(by: number, s: { h: number; pad: number; headY: number }, sy: number): number {
  return by + (-s.h + s.pad + s.headY) * sy;
}

// шапочка сидит на макушке: top — верх спрайта, px — размер пикселя (2 для больших врагов)
function drawSantaHat(ctx: CanvasRenderingContext2D, cx: number, top: number, px: number) {
  const R = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(cx + x * px), Math.round(top + y * px), Math.round(w * px), Math.round(h * px));
  };
  R(-4, -1, 8, 2, '#f4f4f8');   // опушка садится на макушку (чуть заходит в голову)
  R(-3, -4, 6, 2, '#c8232a');   // конус
  R(-2, -5, 4, 1, '#c8232a');
  R(0, -6, 3, 1, '#d8353b');    // кончик клонится вбок
  R(2, -7, 2, 2, '#f4f4f8');    // помпон
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, g: Game) {
  const def = e.def;
  // финальный босс меняет облик с фазой: 1 — базовый, 2 и 3 — свои спрайты
  const ph = e.shownPhase ?? e.phase;
  const s = SPR[def.id === 'finalBoss' && ph > 1 ? 'e_finalBoss' + ph : def.sprite];
  const bottom = e.y + e.r + 2;
  if (e.spawn > 0) {
    const k = 1 - e.spawn / 1.0;
    ctx.fillStyle = `rgba(255,60,90,${0.25 + 0.2 * Math.sin(g.time * 20)})`;
    const rr = Math.max(2, Math.round(e.r * (0.5 + Math.min(1, k) * 0.8)));
    fillCircle(ctx, e.x, e.y + e.r - 1, rr);
    ctx.fillStyle = '#ff8aa0';
    for (let i = 0; i < 6; i++) { const a = g.time * 6 + i; ctx.fillRect(Math.round(e.x + Math.cos(a) * rr), Math.round(e.y + e.r - 1 + Math.sin(a) * rr * 0.6), 1, 1); }
    return;
  }
  const big = def.boss;
  shadow(ctx, e.x, bottom - 1, Math.round(e.r * 2 + (big ? 4 : 0)) * (def.scale || 1));
  let frame = 0;
  let sx = def.scale || 1; let sy = def.scale || 1;
  let bob = 0;
  const moving = Math.abs(e.mx) + Math.abs(e.my) > 1;
  if (s.frames.length >= 4) {
    // гуманоиды с циклом ходьбы: кадры от пройденного пути, а не от таймера
    const beat = Math.floor(e.walkPhase * 2) % 4;
    frame = walkFrame(s, beat, e.walkBlend);
    bob = e.bobY;
  } else if (s.frames.length === 3) { frame = moving ? [1, 0, 2, 0][Math.floor(e.anim * 8) % 4] : 0; bob = moving && Math.floor(e.anim * 8) % 2 ? -1 : 0; }
  else if (def.ai === 'bat') { frame = Math.floor(e.anim * 14) % 2; bob = Math.sin(e.anim * 6) * 2 - 6; }
  else if (def.id === 'lich') { frame = Math.floor(e.anim * 3) % 2; }
  else if (def.ai === 'slime' || def.ai === 'slimeKing') {
    const hop = e.st === 'hop' || e.st === 'jump';
    const wind = e.st === 'jwind';
    if (def.ai === 'slimeKing') {
      if (wind) { sx *= 1.12; sy *= 0.82; } else if (e.st === 'jump') { sx *= 0.9; sy *= 1.12; } else { const k = Math.sin(e.anim * 3); sx *= 1 + k * 0.03; sy *= 1 - k * 0.03; }
    } else if (hop) { sx *= 0.9; sy *= 1.18; bob = -3; }
    else { const k = Math.sin(e.anim * 6 + e.seed); sx *= 1.06 + k * 0.05; sy *= 0.92 - k * 0.05; }
  } else if (moving) { bob = Math.floor(e.anim * 10) % 2 ? -1 : 0; }
  else if (def.id !== 'turret') bob = Math.sin(e.anim * 3) > 0.7 ? -1 : 0;
  if (e.warn > 0 && Math.floor(g.time * 24) % 2 === 0) bob -= 1;

  // появление: резкий «выскок» с лёгким перелётом
  if (e.bornT < 1) {
    const t = e.bornT;
    const pop = t < 0.6 ? 0.3 + 1.2 * (t / 0.6) : 1.5 - 0.5 * ((t - 0.6) / 0.4);
    sx *= pop; sy *= pop;
  }
  // смерть: схлопывание в пол и растворение
  let dieA = 1;
  if (e.dead && e.dying > 0) {
    const dur = def.boss ? 0.5 : 0.34;
    const t = 1 - Math.max(0, e.dying) / dur;
    sx *= 1 + 0.35 * t; sy *= 1 - 0.62 * t; dieA = 1 - t;
  }

  const z = e.z;
  const flip = e.face < 0 && def.id !== 'turret';
  const alpha = e.alpha * dieA;
  const bx = e.x; const by = bottom + bob - z;
  // elite outline
  if (e.elite) {
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) drawSpr(ctx, s, frame, bx + ox, by + oy, { flip, tint: '#ffd23f', alpha: 0.9 * dieA, sx, sy });
  }
  const holdFirst = def.held && Math.sin(e.aim) < -0.3;
  const drawHeld = () => {
    if (!def.held || e.alpha < 0.5) return;
    const key = def.held.slice(2);
    let ang = e.aim;
    if (e.st === 'windup' || e.st === 'lunge') ang = e.aim + (e.st === 'lunge' ? 1.2 : -1.2) * (Math.cos(e.aim) >= 0 ? 1 : -1);
    const pv: [number, number] = key === 'bow' ? [1, 7] : key === 'staff' ? [3, 2] : [2, 1];
    drawWeapon(ctx, key, e.x + Math.cos(e.aim) * 3, by - 7 + Math.sin(e.aim) * 2, ang, pv, { flash: e.flash > 0 });
  };
  if (holdFirst && dieA > 0.2) drawHeld();
  drawSpr(ctx, s, frame, bx, by, { flip, alpha, flash: e.flash > 0 || (e.st === 'fuse' && Math.floor(g.time * 14) % 2 === 0), sx, sy });
  if (e.slow > 0) drawSpr(ctx, s, frame, bx, by, { flip, tint: '#7fdcff', alpha: 0.4 * dieA, sx, sy });
  if (!holdFirst && dieA > 0.2) drawHeld();
  // новогодняя шапочка на макушке (не на умирающих и не на финальном боссе)
  if (wearsSantaHat(def.id) && !e.dead && dieA > 0.9) {
    const top = headTopY(by, s, sy);
    drawSantaHat(ctx, e.x, top, def.boss ? 2 : 1);
  }
  // turret barrel
  if (def.id === 'turret') {
    ctx.save(); ctx.translate(Math.round(e.x), Math.round(e.y - 1)); ctx.rotate(e.aim);
    ctx.fillStyle = '#272c40'; ctx.fillRect(0, -2, 11, 4);
    ctx.fillStyle = '#59627e'; ctx.fillRect(0, -2, 11, 1);
    ctx.fillStyle = '#ff4a4a'; ctx.fillRect(10, -1, 1, 2);
    ctx.restore();
  }
  if (e.warn > 0) {
    ctx.fillStyle = '#ff3a3a';
    const wy = Math.round(by - s.h * sy - 6 - (big ? 4 : 0));
    ctx.fillRect(Math.round(e.x) - 1, wy, 3, 5); ctx.fillRect(Math.round(e.x) - 1, wy + 6, 3, 2);
  }
  // hp bar
  if (!def.boss && e.hp < e.maxHp) {
    const w = Math.max(10, e.r * 2 + 2);
    const y = Math.round(by - s.h * sy - 3);
    ctx.fillStyle = '#10101a'; ctx.fillRect(Math.round(e.x - w / 2) - 1, y - 1, w + 2, 4);
    ctx.fillStyle = e.elite ? '#ffd23f' : '#e0463f'; ctx.fillRect(Math.round(e.x - w / 2), y, Math.round(w * Math.max(0, e.hp / e.maxHp)), 2);
  }
}

function drawBullet(ctx: CanvasRenderingContext2D, b: Bullet, g: Game) {
  const x = Math.round(b.x); const y = Math.round(b.y);
  const rect = (len: number, th: number, col: string, off = 0) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(b.ang);
    ctx.fillStyle = col; ctx.fillRect(-len / 2 + off, -th / 2, len, th);
    ctx.restore();
  };
  switch (b.style) {
    case 'bullet': ctx.fillStyle = '#ffd36b'; fillCircle(ctx, x, y, 2); ctx.fillStyle = '#fff'; ctx.fillRect(x, y, 1, 1); break;
    case 'smg': rect(4, 2, '#ffcf5a'); break;
    case 'rifle': rect(7, 2, '#ffe08a'); rect(3, 1, '#fff', 2); break;
    case 'heavy': ctx.fillStyle = '#ff9a30'; fillCircle(ctx, x, y, 3); ctx.fillStyle = '#ffe9a0'; fillCircle(ctx, x, y, 1); break;
    case 'sniper': rect(14, 3, '#6af0ff'); rect(14, 1, '#fff'); break;
    case 'arrow': rect(11, 1, '#e8dcc0'); rect(3, 3, '#cfd6e6', 5); rect(3, 3, '#e0463f', -5); break;
    case 'bolt': rect(9, 1, '#9aa4c0'); rect(3, 3, '#e8f0ff', 4); break;
    case 'earrow': rect(9, 1, '#c9a15a'); rect(2, 3, '#bbb', 4); break;
    case 'ice': ctx.fillStyle = '#7fdcff'; fillCircle(ctx, x, y, 3); ctx.fillStyle = '#fff'; fillCircle(ctx, x, y, 1); break;
    case 'ricochet': ctx.fillStyle = '#3bc070'; fillCircle(ctx, x, y, 3); ctx.fillStyle = '#c8ffd8'; fillCircle(ctx, x, y, 1); break;
    case 'orb': ctx.fillStyle = '#9a50e0'; fillCircle(ctx, x, y, 3); ctx.fillStyle = '#e0c0ff'; fillCircle(ctx, x, y, 2); ctx.fillStyle = '#fff'; ctx.fillRect(x, y, 1, 1); break;
    case 'fireball': {
      const f = Math.sin(g.time * 30) > 0 ? 4 : 3;
      ctx.fillStyle = '#e0501a'; fillCircle(ctx, x, y, f); ctx.fillStyle = '#ff9a30'; fillCircle(ctx, x, y, f - 1); ctx.fillStyle = '#ffe36b'; fillCircle(ctx, x, y, 1);
      break;
    }
    case 'fire': {
      const k = b.life / b.maxLife;
      ctx.globalAlpha = Math.min(1, k * 1.5);
      ctx.fillStyle = k > 0.6 ? '#fff3a0' : k > 0.35 ? '#ffb030' : '#e0501a';
      fillCircle(ctx, x, y, Math.max(1, Math.round(1 + (1 - k) * 3)));
      ctx.globalAlpha = 1;
      break;
    }
    case 'rocket':
      rect(9, 3, '#cfd4e2'); rect(3, 3, '#e0463f', 4); rect(2, 3, '#555c78', -4);
      break;
    case 'grenade': ctx.fillStyle = '#3d4a30'; fillCircle(ctx, x, y, 3); ctx.fillStyle = b.life < 0.35 && Math.floor(g.time * 16) % 2 ? '#ff4a4a' : '#7a8a5a'; ctx.fillRect(x - 1, y - 1, 2, 2); break;
    case 'void': {
      const r = 5 + Math.sin(g.time * 8) * 1.2;
      ctx.fillStyle = '#6a3fb5'; fillCircle(ctx, x, y, Math.round(r) + 2);
      ctx.fillStyle = '#b66cff'; fillCircle(ctx, x, y, Math.round(r) + 1);
      ctx.fillStyle = '#07020f'; fillCircle(ctx, x, y, Math.round(r));
      glow(ctx, x, y, b.pull, '150,80,255', 0.25);
      break;
    }
    case 'wave': {
      ctx.save(); ctx.translate(x, y); ctx.rotate(b.ang);
      for (let i = -6; i <= 6; i++) {
        const px = -Math.abs(i) * 0.7 + 3;
        ctx.fillStyle = Math.abs(i) < 3 ? '#fff3a0' : '#ff9a30';
        ctx.fillRect(Math.round(px), i, 3, 1);
      }
      ctx.restore();
      break;
    }
    case 'boom': {
      const s = SPR.w_boomerang;
      ctx.save(); ctx.translate(x, y); ctx.rotate(b.ang); ctx.drawImage(s.frames[0], -5, -5); ctx.restore();
      break;
    }
    case 'bone': {
      const s = SPR.w_bone;
      ctx.save(); ctx.translate(x, y); ctx.rotate(g.time * 14 + b.x); ctx.drawImage(s.frames[0], -7, -3); ctx.restore();
      break;
    }
    case 'reflect': ctx.fillStyle = '#9ff'; fillCircle(ctx, x, y, 3); ctx.fillStyle = '#fff'; fillCircle(ctx, x, y, 1); break;
    case 'eorb': ctx.fillStyle = '#d02a50'; fillCircle(ctx, x, y, 3); ctx.fillStyle = '#ff6a8a'; fillCircle(ctx, x, y, 2); ctx.fillStyle = '#ffe0e6'; ctx.fillRect(x, y, 1, 1); break;
    case 'eslime': ctx.fillStyle = '#2f9a4a'; fillCircle(ctx, x, y, b.r + 1); ctx.fillStyle = '#7ae07a'; fillCircle(ctx, x, y, b.r); ctx.fillStyle = '#e0ffe0'; ctx.fillRect(x - 1, y - 1, 1, 1); break;
    default: ctx.fillStyle = '#fff'; fillCircle(ctx, x, y, 2);
  }
}

function drawFx(ctx: CanvasRenderingContext2D, f: import('./types').Fx) {
  const prog = f.t / f.max;
  switch (f.type) {
    case 'slash': {
      const arc = (f.arc * Math.PI) / 180;
      const N = 26;
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        if (u > prog + 0.05 || prog - u > 0.65) continue;
        const pos = f.dir > 0 ? u : 1 - u;
        const sgn = Math.cos(f.ang) >= 0 ? 1 : -1;
        const a = f.ang + (pos - 0.5) * arc * sgn;
        const taper = 1 - (prog - u) / 0.65;
        const th = Math.max(1, Math.round(taper * 4));
        ctx.globalAlpha = Math.max(0, (1 - prog * 0.7)) * Math.min(1, taper + 0.2);
        ctx.fillStyle = f.color;
        const r = f.reach - 2 + (1 - taper) * -2;
        ctx.fillRect(Math.round(f.x + Math.cos(a) * r - th / 2), Math.round(f.y + Math.sin(a) * r - th / 2), th, th);
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'beam': {
      const dx = f.x1 - f.x0; const dy = f.y1 - f.y0; const L = Math.hypot(dx, dy);
      const n = Math.ceil(L / 2);
      const k = 1 - prog;
      const w = Math.max(1, Math.round(f.w * k));
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i <= n; i++) {
        const px = f.x0 + (dx * i) / n; const py = f.y0 + (dy * i) / n;
        ctx.fillStyle = f.color; ctx.globalAlpha = 0.6 * k;
        ctx.fillRect(Math.round(px - w), Math.round(py - w), w * 2, w * 2);
        ctx.globalAlpha = k; ctx.fillStyle = f.core;
        const c = Math.max(1, Math.round(w * 0.6));
        ctx.fillRect(Math.round(px - c / 2), Math.round(py - c / 2), c, c);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      break;
    }
    case 'chain': {
      ctx.globalAlpha = 1 - prog;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#ffe94a'; ctx.lineWidth = 3;
      ctx.beginPath(); f.pts.forEach((p, i) => (i ? ctx.lineTo(Math.round(p.x), Math.round(p.y)) : ctx.moveTo(Math.round(p.x), Math.round(p.y)))); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
      ctx.beginPath(); f.pts.forEach((p, i) => (i ? ctx.lineTo(Math.round(p.x), Math.round(p.y)) : ctx.moveTo(Math.round(p.x), Math.round(p.y)))); ctx.stroke();
      ctx.globalAlpha = 1;
      break;
    }
    case 'ring': {
      const e = 1 - Math.pow(1 - prog, 2);
      const r = f.r0 + (f.r1 - f.r0) * e;
      const n = Math.max(12, Math.round(r * 1.2));
      ctx.globalAlpha = 1 - prog;
      ctx.fillStyle = f.color;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        ctx.fillRect(Math.round(f.x + Math.cos(a) * r), Math.round(f.y + Math.sin(a) * r), 2, 2);
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'blast': {
      const e = 1 - Math.pow(1 - prog, 3);
      const r = Math.max(2, Math.round(f.r * (0.25 + 0.75 * e)));
      ctx.globalAlpha = Math.min(1, (1 - prog) * 1.4);
      ctx.fillStyle = prog < 0.5 ? '#ff7a20' : '#802010'; fillCircle(ctx, f.x, f.y, r);
      ctx.fillStyle = prog < 0.5 ? '#ffc030' : '#c04020'; fillCircle(ctx, f.x, f.y, Math.round(r * 0.75));
      ctx.fillStyle = prog < 0.35 ? '#ffffff' : '#ffe080'; fillCircle(ctx, f.x, f.y, Math.round(r * 0.45 * (1 - prog)));
      ctx.globalAlpha = 1;
      break;
    }
    case 'thrust': {
      ctx.globalCompositeOperation = 'lighter';
      const k = Math.sin(Math.min(1, prog * 1.3) * Math.PI);
      const L = f.len * k;
      ctx.globalAlpha = 1 - prog;
      ctx.fillStyle = '#ffffff';
      for (let s = 6; s < L; s += 2) ctx.fillRect(Math.round(f.x + Math.cos(f.ang) * s), Math.round(f.y + Math.sin(f.ang) * s), 2, 1 + (s > L - 10 ? 1 : 0));
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      break;
    }
    default: break;
  }
}

// ------------------------------------------------------------------ UI
function txt(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', outline = true, maxW = 0) {
  c.font = `${size}px ${FONT}`;
  if (maxW > 0) {
    const mw = c.measureText(s).width;
    if (mw > maxW) { size = Math.max(6, Math.floor(size * maxW / mw)); c.font = `${size}px ${FONT}`; }
  }
  c.textAlign = align;
  c.textBaseline = 'middle';
  if (outline) { c.lineWidth = Math.max(2, size / 3); c.strokeStyle = '#0a0a12'; c.lineJoin = 'round'; c.strokeText(s, x, y); }
  c.fillStyle = color;
  c.fillText(s, x, y);
}

function drawUI(g: Game, camX: number, camY: number) {
  const c = g.uctx;
  const S = g.S;
  const w = g.ui.width; const h = g.ui.height;
  c.clearRect(0, 0, w, h);
  c.imageSmoothingEnabled = false;
  const p = g.player;
  const fs = Math.round(S * 3.2);
  const toX = (x: number) => (x - camX) * S;
  const toY = (y: number) => (y - camY) * S;

  // low hp vignette / hurt flash
  if (p.flash > 0 || p.hp <= 2) {
    const a = p.flash > 0 ? p.flash * 1.5 : 0.1 + 0.08 * Math.sin(g.time * 6);
    const gr = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
    gr.addColorStop(0, 'rgba(255,0,0,0)'); gr.addColorStop(1, `rgba(255,30,30,${Math.min(0.6, a)})`);
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  }

  // floating texts
  for (const t of g.texts) {
    c.globalAlpha = Math.min(1, t.t * 2.5);
    txt(c, t.text, toX(t.x), toY(t.y), Math.round(fs * t.size * 0.9), t.color, 'center');
  }
  c.globalAlpha = 1;
  if (g.prompt && g.state === 'playing' && getSettings().hints) txt(c, g.prompt.text, toX(g.prompt.x), toY(g.prompt.y), fs, g.prompt.color, 'center');

  // HUD: bars
  const bx = 8 * S; let by = 8 * S;
  const bw = 62 * S; const bh = 8 * S;
  const bar = (val: number, max: number, col: string, dark: string, label: string) => {
    c.fillStyle = '#0a0a12'; c.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    c.fillStyle = dark; c.fillRect(bx, by, bw, bh);
    c.fillStyle = col; c.fillRect(bx, by, Math.max(0, bw * Math.min(1, val / max)), bh);
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(bx, by, Math.max(0, bw * Math.min(1, val / max)), Math.max(1, bh * 0.28));
    txt(c, label, bx + bw / 2, by + bh / 2 + 1, Math.round(fs * 0.8), '#fff', 'center');
    by += bh + 5 * S;
  };
  bar(p.hp, p.maxHp, '#e0463f', '#4a1418', `${Math.ceil(p.hp)}/${p.maxHp}`);
  bar(p.armor, p.maxArmor, '#9fb3d1', '#2a3244', `${p.armor}/${p.maxArmor}`);
  bar(p.energy, p.maxEnergy, '#4aa8ff', '#14284a', `${Math.floor(p.energy)}/${p.maxEnergy}`);
  // coins
  c.fillStyle = '#ffd23f'; c.fillRect(bx, by + 1, 4 * S, 4 * S);
  c.fillStyle = '#7a5a10'; c.fillRect(bx + S, by + 2 * S, 2 * S, 2 * S);
  txt(c, String(p.coins), bx + 7 * S, by + 2.5 * S, fs, '#ffe9a0');
  txt(c, tr('Этаж {v0}', { v0: g.floor }), bx + 30 * S, by + 2.5 * S, fs, '#cfd6e6');
  // kill streak with coin multiplier
  if (g.streak >= 2) {
    const mult = g.comboMult();
    const hot = g.streakT < 0.8;
    const pulse = 1 + Math.sin(g.time * (hot ? 22 : 10)) * (hot ? 0.14 : 0.06);
    const label = mult > 1 ? tr('СЕРИЯ x{v0} · МОНЕТЫ x{v1}', { v0: g.streak, v1: mult }) : tr('СЕРИЯ x{v0}', { v0: g.streak });
    txt(c, label, bx, by + 9 * S, Math.round(fs * pulse), hot && Math.sin(g.time * 30) > 0 ? '#fff2c0' : '#ffb02e', 'left', true, 70 * S);
    c.fillStyle = '#3a2a10'; c.fillRect(bx, by + 13 * S, 34 * S, 2 * S);
    c.fillStyle = hot ? '#ff6a3c' : '#ffb02e'; c.fillRect(bx, by + 13 * S, 34 * S * Math.max(0, g.streakT / 3), 2 * S);
  }
  // combo level-up banner
  if (g.comboBanner) {
    const t = g.comboBanner.t;
    const k = Math.min(1, (1.6 - t) * 5); // pop-in
    const sc = 0.6 + 0.4 * k + (1.6 - t < 0.25 ? Math.sin((1.6 - t) / 0.25 * Math.PI) * 0.25 : 0);
    c.globalAlpha = Math.min(1, t * 2.5);
    txt(c, tr('КОМБО x{v0}!', { v0: g.comboBanner.n }), w / 2, h * 0.3, Math.round(fs * 2 * sc), '#ffb02e', 'center');
    txt(c, tr('больше монет за убийства'), w / 2, h * 0.3 + fs * 2.2, Math.round(fs * 0.8), '#ffe9a0', 'center');
    c.globalAlpha = 1;
  }

  // minimap
  drawMinimap(g, c, w, S);
  if (getSettings().arrow) drawObjective(g, c, w, h, S, camX, camY);
  if (getSettings().fps) {
    const now = performance.now();
    fpsAcc.n++;
    if (now - fpsAcc.t >= 500) { fpsAcc.v = Math.round((fpsAcc.n * 1000) / (now - fpsAcc.t)); fpsAcc.n = 0; fpsAcc.t = now; }
    txt(c, `FPS ${fpsAcc.v}`, 8 * S, h - 8 * S, Math.round(fs * 0.7), '#9fd8ff', 'left');
  }

  // boss bar
  const boss = g.enemies.find((e) => e.def.boss && !e.dead);
  if (boss && boss.spawn <= 0) {
    const bwid = Math.min(w * 0.5, 180 * S); const x = w / 2 - bwid / 2; const y = 12 * S;
    c.fillStyle = '#0a0a12'; c.fillRect(x - 3, y - 3, bwid + 6, 8 * S + 6);
    c.fillStyle = '#3a1218'; c.fillRect(x, y, bwid, 8 * S);
    c.fillStyle = '#e0463f'; c.fillRect(x, y, bwid * Math.max(0, boss.hp / boss.maxHp), 8 * S);
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x, y, bwid * Math.max(0, boss.hp / boss.maxHp), 2 * S);
    txt(c, boss.def.name, w / 2, y + 4 * S + 1, fs, '#fff', 'center');
  }

  // weapons (bottom right)
  const wx = w - 8 * S; const wy = h - 8 * S;
  drawWeaponPanel(g, c, wx, wy, S, fs);

  // crosshair
  if (!g.touch.on || g.mouse.x) {
    const mx = g.mouse.x; const my = g.mouse.y; const r = 5 * S;
    c.fillStyle = '#fff'; c.strokeStyle = '#0a0a12';
    const t = Math.max(1, Math.round(S * 0.6));
    for (const [dx, dy, ww, hh] of [[-r - 2 * S, -t / 2, 3 * S, t], [r - S, -t / 2, 3 * S, t], [-t / 2, -r - 2 * S, t, 3 * S], [-t / 2, r - S, t, 3 * S]] as number[][]) {
      c.fillStyle = '#0a0a12'; c.fillRect(mx + dx - 1, my + dy - 1, ww + 2, hh + 2);
      c.fillStyle = '#ffffff'; c.fillRect(mx + dx, my + dy, ww, hh);
    }
    const wd = g.curWeapon().def;
    if (wd.charge > 0 && p.charge > 0) {
      c.strokeStyle = '#ffc83d'; c.lineWidth = S;
      c.beginPath(); c.arc(mx, my, r + 3 * S, -Math.PI / 2, -Math.PI / 2 + (p.charge / wd.charge) * Math.PI * 2); c.stroke();
    }
  }

  // кат-сцена смены фазы: чёрные полосы сверху и снизу, въезжают и уезжают
  if (g.cut && g.cut.bars > 0.01) {
    const bar = Math.round(h * 0.13 * g.cut.bars);
    c.globalAlpha = 1;
    c.fillStyle = '#000';
    c.fillRect(0, 0, w, bar);
    c.fillRect(0, h - bar, w, bar);
  }
  // диалог кат-сцены: плашка внизу, реплика печатается по буквам
  if (g.cut && g.cut.stage === 'talk' && g.cut.lines.length) {
    const cut = g.cut; const L = cut.lines[cut.li];
    const bw = Math.round(w * 0.8); const bh = Math.round(S * 17);
    const bx = Math.round((w - bw) / 2); const by = h - bh - Math.round(S * 5);
    c.globalAlpha = 0.9; c.fillStyle = '#0a0810'; c.fillRect(bx, by, bw, bh);
    c.globalAlpha = 1; c.strokeStyle = L.who === 'boss' ? '#a4501e' : '#3f7f96'; c.lineWidth = Math.max(1, S / 2);
    c.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    const name = L.who === 'boss' ? tr(cut.boss.def.name) : tr(g.player.hero.name);
    txt(c, name, bx + S * 5, by + S * 5, Math.round(S * 4.2), L.who === 'boss' ? '#ff9a4a' : '#9fe3ff', 'left');
    const lineText = tr(L.text);
    const shown = lineText.slice(0, Math.floor(cut.chars));
    txt(c, shown, bx + S * 5, by + S * 10, Math.round(S * 4), '#f4ecd8', 'left', true, bw - S * 10);
    if (cut.chars >= lineText.length) {
      txt(c, tr('E / Enter / клик — дальше'), bx + bw - S * 5, by + bh - S * 3, Math.round(S * 3), '#9a8f7a', 'right');
    }
  }
  // banner
  if (g.banner) {
    const a = Math.min(1, g.banner.t * 1.5, (3 - g.banner.t) * 3 + 0.2);
    c.globalAlpha = Math.max(0, Math.min(1, a));
    txt(c, g.banner.text, w / 2, h * 0.22, Math.round(S * 7), '#ffe9a0', 'center');
    txt(c, g.banner.sub, w / 2, h * 0.22 + S * 10, Math.round(S * 3), '#cfd6e6', 'center');
    c.globalAlpha = 1;
  }

  // touch UI
  if (g.touch.on) drawTouch(g, c, w, h, fs);
  // mute indicator
  if (muted) txt(c, tr('ЗВУК ВЫКЛ'), w - 8 * S, 60 * S + 4 * S, Math.round(fs * 0.7), '#888', 'right');
}

// edge arrow pointing to the portal (or the boss room when known)
function drawObjective(g: Game, c: CanvasRenderingContext2D, w: number, h: number, S: number, camX: number, camY: number) {
  let tx = 0; let ty = 0; let col = '#6ab8ff'; let label = '';
  if (g.portal) {
    tx = g.portal.x; ty = g.portal.y; col = '#6ab8ff'; label = tr('ПОРТАЛ');
  } else {
    const rooms = g.level.rooms;
    const bossRoom = rooms.find((r) => r.type === 'boss' && r.state !== 'cleared');
    if (!bossRoom) return;
    const known = bossRoom.visited || (bossRoom.parent >= 0 && rooms[bossRoom.parent].visited) || rooms.some((o) => o.parent === bossRoom.id && o.visited);
    if (!known) return;
    tx = (bossRoom.x + bossRoom.w / 2) * T; ty = (bossRoom.y + bossRoom.h / 2) * T; col = '#ff5a5a'; label = tr('БОСС');
  }
  const sx = tx - camX; const sy = ty - camY;
  const m = 26 * S;
  if (sx > m && sx < w - m && sy > m && sy < h - m) return; // target on screen
  const cx = w / 2; const cy = h / 2;
  const ang = Math.atan2(sy - cy, sx - cx);
  const reach = Math.max(w, h);
  const ex = Math.max(m, Math.min(w - m, cx + Math.cos(ang) * reach));
  const ey = Math.max(m, Math.min(h - m, cy + Math.sin(ang) * reach));
  const pulse = 0.7 + 0.3 * Math.sin(g.time * 6);
  c.save();
  c.translate(ex, ey);
  c.rotate(ang);
  c.globalAlpha = pulse;
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(10 * S, 0);
  c.lineTo(-6 * S, -6 * S);
  c.lineTo(-6 * S, 6 * S);
  c.closePath();
  c.fill();
  c.restore();
  c.globalAlpha = 1;
  txt(c, label, ex, ey + 12 * S, Math.round(S * 3), col, 'center');
}

function drawMinimap(g: Game, c: CanvasRenderingContext2D, w: number, S: number) {
  const rooms = g.level.rooms;
  let minX = 1e9; let minY = 1e9; let maxX = 0; let maxY = 0;
  for (const r of rooms) { minX = Math.min(minX, r.x); minY = Math.min(minY, r.y); maxX = Math.max(maxX, r.x + r.w); maxY = Math.max(maxY, r.y + r.h); }
  const boxW = 64 * S; const boxH = 46 * S;
  const sc = Math.min(boxW / (maxX - minX), boxH / (maxY - minY));
  const ox = w - 8 * S - boxW + (boxW - (maxX - minX) * sc) / 2; const oy = 8 * S + (boxH - (maxY - minY) * sc) / 2;
  c.fillStyle = 'rgba(8,8,18,0.55)';
  c.fillRect(w - 8 * S - boxW - 4, 8 * S - 4, boxW + 8, boxH + 8);
  const known = (r: import('./level').Room) => r.visited || (r.parent >= 0 && rooms[r.parent].visited) || rooms.some((o) => o.parent === r.id && o.visited);
  // corridors
  c.strokeStyle = 'rgba(120,130,170,0.6)'; c.lineWidth = Math.max(1, S * 0.6);
  for (const r of rooms) {
    if (r.parent < 0 || !known(r)) continue;
    const a = rooms[r.parent];
    if (!(r.visited || a.visited)) continue;
    c.beginPath();
    c.moveTo(ox + (a.x + a.w / 2 - minX) * sc, oy + (a.y + a.h / 2 - minY) * sc);
    c.lineTo(ox + (r.x + r.w / 2 - minX) * sc, oy + (r.y + r.h / 2 - minY) * sc);
    c.stroke();
  }
  for (const r of rooms) {
    if (!known(r)) continue;
    const x = ox + (r.x - minX) * sc; const y = oy + (r.y - minY) * sc;
    const cur = g.curRoom === r;
    c.fillStyle = r.visited ? (r.state === 'active' ? '#8a2a2a' : cur ? '#5a6290' : '#3a4062') : '#1e2236';
    c.fillRect(x, y, r.w * sc, r.h * sc);
    c.strokeStyle = cur ? '#ffd23f' : r.type === 'boss' ? '#e0463f' : r.type === 'treasure' ? '#ffb02e' : r.type === 'trial' ? '#7ad7c4' : '#6a7298';
    c.lineWidth = Math.max(1, S * 0.5);
    c.strokeRect(x, y, r.w * sc, r.h * sc);
    if (r.type === 'boss') { c.fillStyle = '#e0463f'; c.fillRect(x + r.w * sc / 2 - S, y + r.h * sc / 2 - S, 2 * S, 2 * S); }
    if (r.type === 'treasure') { c.fillStyle = '#ffb02e'; c.fillRect(x + r.w * sc / 2 - S, y + r.h * sc / 2 - S, 2 * S, 2 * S); }
    if (r.type === 'trial') { c.fillStyle = '#7ad7c4'; c.fillRect(x + r.w * sc / 2 - S, y + r.h * sc / 2 - S, 2 * S, 2 * S); }
  }
  if (Math.floor(g.time * 3) % 2 === 0) {
    c.fillStyle = '#7bf0a0';
    c.fillRect(ox + (g.player.x / T - minX) * sc - S, oy + (g.player.y / T - minY) * sc - S, 2 * S, 2 * S);
  }
  if (g.portal) {
    c.fillStyle = '#6ab8ff';
    c.fillRect(ox + (g.portal.x / T - minX) * sc - S, oy + (g.portal.y / T - minY) * sc - S, 2 * S, 2 * S);
  }
}

function drawWeaponPanel(g: Game, c: CanvasRenderingContext2D, wx: number, wy: number, S: number, fs: number) {
  const p = g.player;
  const pw = 100 * S; const ph = 28 * S;
  // skill button
  const sr = 12 * S;
  const sx = wx - sr; const sy = wy - ph - sr - 6 * S;
  const ready = p.skillCd <= 0;
  c.fillStyle = 'rgba(8,8,18,0.7)'; c.beginPath(); c.arc(sx, sy, sr + 2, 0, Math.PI * 2); c.fill();
  c.fillStyle = ready ? '#2a6a4a' : '#2a2f44'; c.beginPath(); c.arc(sx, sy, sr, 0, Math.PI * 2); c.fill();
  if (!ready) {
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.beginPath(); c.moveTo(sx, sy);
    c.arc(sx, sy, sr, -Math.PI / 2, -Math.PI / 2 + (p.skillCd / p.hero.skillCd) * Math.PI * 2); c.closePath(); c.fill();
  }
  c.strokeStyle = ready ? '#7bf0a0' : '#4a5070'; c.lineWidth = Math.max(2, S * 0.7); c.beginPath(); c.arc(sx, sy, sr, 0, Math.PI * 2); c.stroke();
  const icon = { knight: '⚔', rogue: '»', wizard: '✦', engineer: '⚙', paladin: '✚', hunter: '➶', berserker: '☠', raven: '↯', thunder: 'ϟ', aurel: '⧗' }[p.hero.id] || '★';
  txt(c, icon, sx, sy + 1, Math.round(S * 8), ready ? '#fff' : '#889', 'center', false);
  txt(c, ready ? tr('ПРОБЕЛ') : p.skillCd.toFixed(1), sx, sy + sr + 5 * S, Math.round(fs * 0.75), ready ? '#7bf0a0' : '#99a', 'center');

  // current weapon
  const drawSlot = (idx: number, x: number, y: number, ww: number, hh: number, active: boolean) => {
    const wi = p.weapons[idx];
    c.fillStyle = active ? 'rgba(8,8,18,0.8)' : 'rgba(8,8,18,0.5)';
    c.fillRect(x, y, ww, hh);
    if (!wi) { c.strokeStyle = '#2f3450'; c.lineWidth = 2; c.strokeRect(x, y, ww, hh); return; }
    const col = RARITY_COLORS[wi.def.rarity];
    c.strokeStyle = active ? col : '#3a3f5a'; c.lineWidth = active ? Math.max(2, S * 0.8) : 2; c.strokeRect(x, y, ww, hh);
    const s = SPR['w_' + wi.def.id];
    const sc = active ? Math.min(S * 1.6, (ww * 0.34) / s.w) : Math.min(S * 0.9, (ww * 0.55) / s.w);
    c.drawImage(s.frames[0], x + ww * (active ? 0.2 : 0.5) - (s.w * sc) / 2, y + hh / 2 - (s.h * sc) / 2, s.w * sc, s.h * sc);
    if (active) {
      txt(c, wi.def.name, x + ww * 0.42, y + hh * 0.26, Math.round(fs * 0.8), col, 'left', true, ww * 0.55);
      c.save();
      c.textAlign = 'left';
      txt(c, wi.def.cost > 0 ? `⚡ ${wi.def.cost}` : tr('бесплатно'), x + ww * 0.42, y + hh * 0.7, Math.round(fs * 0.8), wi.def.cost > p.energy ? '#ff6a6a' : '#6ab0ff', 'left');
      c.restore();
      if (wi.cd > 0 && wi.def.charge === 0) { c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(x, y + hh - 3, ww * Math.min(1, wi.cd * wi.def.rate), 3); }
    }
  };
  drawSlot(1 - p.cur, wx - pw - 34 * S, wy - ph * 0.8, 30 * S, ph * 0.8, false);
  drawSlot(p.cur, wx - pw, wy - ph, pw, ph, true);
  if (p.weapons[1]) txt(c, 'Q', wx - pw - 4 * S, wy - ph * 0.8 - 2 * S, Math.round(fs * 0.7), '#99a', 'right');
  if (p.dual > 0) txt(c, tr('ДВОЙНОЙ ОГОНЬ {v0}', { v0: p.dual.toFixed(1) }), wx - pw / 2, wy - ph - 3 * S, Math.round(fs * 0.7), '#ffc83d', 'center');
}

function drawTouch(g: Game, c: CanvasRenderingContext2D, w: number, h: number, fs: number) {
  const t = g.touch;
  const ring = (x: number, y: number, r: number, col: string) => { c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); };
  if (t.moveId >= 0) { ring(t.mox, t.moy, 50, 'rgba(255,255,255,0.35)'); c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(t.mx, t.my, 20, 0, Math.PI * 2); c.fill(); }
  if (t.aimId >= 0) { ring(t.aox, t.aoy, 50, 'rgba(255,120,120,0.4)'); c.fillStyle = 'rgba(255,120,120,0.4)'; c.beginPath(); c.arc(t.ax, t.ay, 20, 0, Math.PI * 2); c.fill(); }
  const names: Record<string, string> = { skill: tr('СКИЛЛ'), swap: tr('СМЕНА'), use: 'E' };
  for (const b of g.touchButtons(w, h)) {
    c.fillStyle = 'rgba(20,24,40,0.6)'; c.beginPath(); c.arc(b.x, b.y, b.r, 0, Math.PI * 2); c.fill();
    ring(b.x, b.y, b.r, 'rgba(255,255,255,0.5)');
    txt(c, names[b.id], b.x, b.y, Math.round(fs * 0.6), '#fff', 'center');
  }
}

export { WEAPON_BY_ID };
