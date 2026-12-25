// Лобби — комната, по которой ходит герой. Камера и эффекты такие же, как в подземелье:
// тот же масштаб пикселей, камера следит за героем, тряска экрана, пыль из-под ног,
// искорки и мерцание огней. Торговка за прилавком, старейшина у доски, сундук и портал.
import { initSprites, SPR, THEMES } from './sprites';
import { getSettings } from './settings';
import { t } from './i18n';

// Комната больше экрана: камера следит за героем, как в подземелье
export const WORLD_W = 512;
export const WORLD_H = 256;
export const LW = WORLD_W; // имена для совместимости
export const LH = WORLD_H;

export interface Box { x: number; y: number; w: number; h: number }

// Стены и мебель: в них герой не проходит
export const LOBBY_SOLIDS: Box[] = [
  { x: 8, y: 56, w: 24, h: 48 },    // книжный шкаф
  { x: 40, y: 118, w: 112, h: 14 }, // прилавок торговки
  { x: 40, y: 150, w: 34, h: 22 },  // доска квестов
  { x: 92, y: 184, w: 16, h: 8 },   // ноги старейшины
  { x: 413, y: 178, w: 14, h: 8 },  // кузнец-оружейник (ноги в 420,184)
  { x: 472, y: 136, w: 18, h: 24 }, // кристаллы
  { x: 8, y: 196, w: 20, h: 18 },   // горшок с цветком
  { x: 484, y: 196, w: 20, h: 18 }, // второй горшок
  { x: 294, y: 118, w: 16, h: 12 }, // колонна у центра
  // декорации по комнате
  { x: 40, y: 214, w: 10, h: 10 },  // бочка
  { x: 54, y: 222, w: 10, h: 10 },  // бочка
  { x: 126, y: 210, w: 14, h: 14 }, // ящики
  { x: 180, y: 70, w: 30, h: 10 },  // стол у стены
  { x: 176, y: 124, w: 10, h: 10 }, // колонна с факелом
  { x: 360, y: 124, w: 10, h: 10 }, // колонна с факелом
  { x: 372, y: 214, w: 14, h: 10 }, // мешки
  { x: 470, y: 226, w: 10, h: 10 }, // бочка у портала
  { x: 18, y: 150, w: 10, h: 10 },  // бочка у левой стены
  { x: 440, y: 212, w: 14, h: 14 }, // ящик у сундука
  // жители комнаты (ноги на точке)
  { x: 353, y: 220, w: 14, h: 8 },  // бродяга у стены
  { x: 394, y: 94, w: 14, h: 8 },   // стражник у портала
  { x: 143, y: 164, w: 14, h: 8 },  // маг у стеллажа
  { x: 228, y: 100, w: 18, h: 10 }, // сундук с бойцами
  { x: 322, y: 196, w: 16, h: 8 },  // подставка колеса фортуны
  { x: 152, y: 212, w: 10, h: 8 },  // ёлка
  { x: 295, y: 215, w: 9, h: 8 },   // подарки
];

// Границы, по которым можно ходить (внутри стен)
export const LOBBY_BOUNDS = { x0: 10, y0: 48, x1: WORLD_W - 10, y1: WORLD_H - 12 };
export const LOBBY_SPAWN = { x: 256, y: 212 };

// Жители комнаты: без подсказок, стоят на месте и дышат. Ноги в точке (x, y)
export const LOBBY_NPCS: { key: string; x: number; y: number; flip: boolean; phase: number }[] = [
  { key: 'h_rogue', x: 360, y: 226, flip: true, phase: 0.5 },
  { key: 'h_knight', x: 402, y: 100, flip: false, phase: 1.2 },
  { key: 'h_wizard', x: 150, y: 170, flip: false, phase: 2.1 },
];

// Точки взаимодействия: рядом с ними появляется подсказка и работает E / клик
// Подписи на стенах и у объектов рисует HTML поверх канваса: их размер не зависит от масштаба пикселей
export const LOBBY_LABELS = [
  { text: 'ПОРТАЛ', x: 452, y: 58, color: '#e0c0ff' },
  { text: 'ЛАВКА', x: 96, y: 61, color: '#ffc83d' },
  { text: 'СУНДУКИ', x: 237, y: 94, color: '#ffc83d' },
  { text: 'КОЛЕСО', x: 330, y: 184, color: '#e0a0ff' },
];

export interface Spot { id: 'merchant' | 'elder' | 'smith' | 'portal' | 'chest' | 'wheel'; x: number; y: number; r: number; prompt: string }
export const LOBBY_SPOTS: Spot[] = [
  { id: 'merchant', x: 96, y: 118, r: 30, prompt: 'E — торговля' },
  { id: 'elder', x: 100, y: 176, r: 30, prompt: 'E — квесты' },
  { id: 'smith', x: 420, y: 178, r: 30, prompt: 'E — снаряжение' },
  { id: 'portal', x: 452, y: 98, r: 34, prompt: 'E — в поход' },
  { id: 'chest', x: 237, y: 116, r: 26, prompt: 'E — сундуки' },
  { id: 'wheel', x: 330, y: 214, r: 26, prompt: 'E — колесо' },
];

// Герой занимает прямоугольник 8×6 вокруг точки ног
const HALF_W = 4; const HALF_H = 3;

export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// Может ли герой стоять в точке (x, y): внутри границ и не в мебели
export function canStand(x: number, y: number): boolean {
  const { x0, y0, x1, y1 } = LOBBY_BOUNDS;
  if (x - HALF_W < x0 || x + HALF_W > x1 || y - HALF_H < y0 || y + HALF_H > y1) return false;
  const box = { x: x - HALF_W, y: y - HALF_H, w: HALF_W * 2, h: HALF_H * 2 };
  return !LOBBY_SOLIDS.some((s) => overlaps(box, s));
}

export function nearSpot(x: number, y: number): Spot | null {
  let best: Spot | null = null; let bd = Infinity;
  for (const s of LOBBY_SPOTS) {
    const d = Math.hypot(x - s.x, y - s.y);
    if (d < s.r && d < bd) { bd = d; best = s; }
  }
  return best;
}

// ------------------------------------------------------------------ константы сцены
const WALK_SPEED = 80;     // пикселей мира в секунду (как у героя в подземелье)
const STRIDE = 7.5;        // пикселей на один шаг
const PORTAL_DELAY = 0.6;  // вспышка и тряска перед входом в поход
const TORCHES = [22, 72, 192, 312, 432, 492];
const PORTAL = { x: 452, y: 98 };
const CRYSTALS: [number, number, string][] = [[474, 170, '#5ef2ff'], [484, 166, '#ff6ad5'], [478, 152, '#ff6ad5'], [488, 176, '#5ef2ff']];
const SPARK_COLORS = ['#ffe36b', '#ff6ad5', '#5ef2ff', '#b66cff', '#ffffff'];
// высота подсказки над каждым объектом
const PROMPT_Y: Record<Spot['id'], number> = { merchant: 136, elder: 150, smith: 150, portal: 112, chest: 130, wheel: 228 };

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

interface Part { x: number; y: number; vx: number; vy: number; t: number; max: number; c: string; size: number; grav: number }

// Что показать поверх канваса в этом кадре (координаты — CSS-пиксели экрана)
export interface LobbyFrame {
  prompt: { text: string; x: number; y: number } | null;
  labels: { text: string; x: number; y: number; color: string }[];
}

export interface LobbyHooks {
  onInteract: (id: Spot['id']) => void;
  onNear: (id: Spot['id'] | null) => void;
  onFrame?: (f: LobbyFrame) => void;
}

export class LobbyScene {
  px = LOBBY_SPAWN.x; py = LOBBY_SPAWN.y;
  face = 1;
  moving = false;
  time = 0;
  enabled = true;
  near: Spot['id'] | null = null;
  // камера и тряска — как в подземелье
  cam = { x: LOBBY_SPAWN.x, y: LOBBY_SPAWN.y };
  shakePow = 0;
  // походка: фаза шагов, сила покачивания, сжатие на шаге
  walkPhase = 0; walkBlend = 0; idleT = 0; stepParity = 0; squashT = 0;
  // подпрыгивание жителей при разговоре
  hop: Record<Spot['id'], number> = { merchant: 0, elder: 0, smith: 0, portal: 0, chest: 0, wheel: 0 };
  portalT = -1; // отсчёт перед входом в поход (-1 — не идёт)
  private parts: Part[] = [];
  private mouseW: { x: number; y: number } | null = null;
  private keys = new Set<string>();
  private target: { x: number; y: number; spot: Spot['id'] | null } | null = null;
  private ambT = 0; private flameT = 0;
  private raf = 0; private last = 0; private running = false;
  private hero: string;
  private companion: string | null;
  private S = 3; private VW = 0; private VH = 0;
  private screen: CanvasRenderingContext2D;
  private ctx: CanvasRenderingContext2D; // куда рисуем сейчас: буфер мира или экран
  private buf: HTMLCanvasElement; private bufCtx: CanvasRenderingContext2D;
  private darkCv: HTMLCanvasElement; private darkCtx: CanvasRenderingContext2D;

  constructor(private cv: HTMLCanvasElement, private hooks: LobbyHooks, hero: string, companion: string | null) {
    this.hero = hero; this.companion = companion;
    this.screen = cv.getContext('2d')!;
    this.buf = document.createElement('canvas'); this.buf.width = WORLD_W; this.buf.height = WORLD_H;
    this.bufCtx = this.buf.getContext('2d')!;
    this.darkCv = document.createElement('canvas'); this.darkCv.width = WORLD_W; this.darkCv.height = WORLD_H;
    this.darkCtx = this.darkCv.getContext('2d')!;
    this.ctx = this.bufCtx;
    for (const c of [this.screen, this.bufCtx, this.darkCtx]) c.imageSmoothingEnabled = false;
    this.resize();
    initSprites();
  }

  setLoadout(hero: string, companion: string | null) { this.hero = hero; this.companion = companion; }

  // масштаб пикселей и размер вида — те же формулы, что в подземелье
  private resize = () => {
    const w = window.innerWidth; const h = window.innerHeight;
    this.S = Math.max(2, Math.round(Math.min(h / 270, w / 380)));
    this.VW = Math.ceil(w / this.S); this.VH = Math.ceil(h / this.S);
    this.cv.width = this.VW; this.cv.height = this.VH;
    this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
    this.screen.imageSmoothingEnabled = false;
  };

  start() {
    if (this.running) return;
    this.running = true;
    this.resize();
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clearKeys);
    window.addEventListener('resize', this.resize);
    this.cv.addEventListener('pointerdown', this.onPointer);
    this.cv.addEventListener('pointermove', this.onMove);
    this.cv.addEventListener('pointerleave', this.onLeave);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clearKeys);
    window.removeEventListener('resize', this.resize);
    this.cv.removeEventListener('pointerdown', this.onPointer);
    this.cv.removeEventListener('pointermove', this.onMove);
    this.cv.removeEventListener('pointerleave', this.onLeave);
  }

  setEnabled(v: boolean) {
    this.enabled = v;
    if (!v) { this.keys.clear(); this.target = null; this.moving = false; }
  }

  private clearKeys = () => { this.keys.clear(); };

  private shake(n: number) {
    const k = getSettings().shake;
    if (k <= 0) return;
    this.shakePow = Math.min(12, Math.max(this.shakePow, n * k));
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.enabled || this.portalT >= 0) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { this.keys.add(k); this.target = null; e.preventDefault(); }
    if (k === 'e' || k === 'enter') {
      const s = nearSpot(this.px, this.py);
      if (s) this.interact(s.id);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.key.toLowerCase()); };

  // экран -> мир: учитываем текущий вид камеры
  private toWorld(clientX: number, clientY: number) {
    const r = this.cv.getBoundingClientRect();
    const v = this.view();
    return { x: v.x + (clientX - r.left) * (this.VW / r.width), y: v.y + (clientY - r.top) * (this.VH / r.height) };
  }

  // клик / касание: идём к точке, а когда дошли — срабатывает взаимодействие
  private onPointer = (e: PointerEvent) => {
    if (!this.enabled || this.portalT >= 0) return;
    const { x, y } = this.toWorld(e.clientX, e.clientY);
    const spot = LOBBY_SPOTS.find((s) => Math.hypot(x - s.x, y - s.y) < s.r + 4);
    this.target = spot ? { x: spot.x, y: spot.y + 14, spot: spot.id } : { x: clamp(x, LOBBY_BOUNDS.x0 + 4, LOBBY_BOUNDS.x1 - 4), y: clamp(y, LOBBY_BOUNDS.y0 + 3, LOBBY_BOUNDS.y1 - 3), spot: null };
  };

  // курсор над сценой: камера немного смотрит в его сторону, как в подземелье
  private onMove = (e: PointerEvent) => { this.mouseW = this.toWorld(e.clientX, e.clientY); };
  private onLeave = () => { this.mouseW = null; };

  private loop = (t: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    this.update(dt);
    this.draw();
    this.raf = requestAnimationFrame(this.loop);
  };

  // взаимодействие: торговля, квесты и сундук — рывок жителя и лёгкая тряска;
  // портал — вспышка, тряска и только потом вход в поход
  private interact(id: Spot['id']) {
    if (this.portalT >= 0) return;
    const s = LOBBY_SPOTS.find((x) => x.id === id)!;
    this.burst(s.x, s.y - 6, 14, '#ffe36b');
    if (id === 'portal') { this.portalT = 0; this.shake(10); return; }
    this.hop[id] = 0.45;
    this.shake(2.5);
    this.hooks.onInteract(id);
  }

  private move(dx: number, dy: number) {
    if (dx && canStand(this.px + dx, this.py)) this.px += dx;
    if (dy && canStand(this.px, this.py + dy)) this.py += dy;
  }

  private footstep() {
    this.squashT = 0.12;
    this.shake(0.25);
    const st = getSettings();
    if (st.particles <= 0) return;
    const side = this.stepParity ? 1 : -1;
    const bx = this.px + side * 3 * (this.face < 0 ? -1 : 1);
    for (let i = 0; i < Math.max(1, Math.round(2 * st.particles)); i++) {
      this.parts.push({
        x: bx + rnd(-1, 1), y: this.py + 5 + rnd(-1, 1),
        vx: -side * 14 * (this.face < 0 ? -1 : 1) + rnd(-6, 6), vy: rnd(-12, -3),
        t: rnd(0.22, 0.34), max: 0.34, c: '#b9b2a0', size: 1, grav: -18,
      });
    }
  }

  private burst(x: number, y: number, n: number, c: string) {
    const dens = getSettings().particles;
    if (dens <= 0) return;
    for (let i = 0; i < Math.round(n * dens); i++) {
      const a = Math.random() * Math.PI * 2; const s = rnd(10, 46);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 8, t: rnd(0.4, 0.8), max: 0.8, c: Math.random() < 0.3 ? '#ffffff' : c, size: 1, grav: 60 });
    }
  }

  private spawnPart(p: Part) {
    if (this.parts.length > 420) return;
    this.parts.push(p);
  }

  update(dt: number) {
    this.time += dt;
    let dx = 0; let dy = 0;
    if (this.enabled && this.portalT < 0) {
      if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;
      if (this.keys.has('w') || this.keys.has('arrowup')) dy -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) dy += 1;
      if (!dx && !dy && this.target) {
        const tx = this.target.x - this.px; const ty = this.target.y - this.py;
        const d = Math.hypot(tx, ty);
        if (d < 2) {
          const id = this.target.spot; this.target = null;
          if (id) this.interact(id);
        } else { dx = tx / d; dy = ty / d; }
      }
    }
    const len = Math.hypot(dx, dy) || 1;
    const step = WALK_SPEED * dt;
    this.moving = !!(dx || dy);
    if (dx) this.face = dx > 0 ? 1 : -1;
    this.move((dx / len) * step, 0);
    this.move(0, (dy / len) * step);

    // походка: фаза от пройденного пути, шаг — пыль и сжатие
    const k = 1 - Math.exp(-13 * dt);
    this.walkBlend += ((this.moving ? 1 : 0) - this.walkBlend) * k;
    if (this.walkBlend < 0.004) this.walkBlend = 0;
    if (this.moving) {
      const prev = Math.floor(this.walkPhase);
      this.walkPhase += step / STRIDE;
      this.idleT = 0;
      if (Math.floor(this.walkPhase) !== prev) { this.stepParity ^= 1; this.footstep(); }
    } else {
      this.idleT += dt;
      if (this.walkBlend < 0.05) this.walkPhase = 0;
    }
    if (this.squashT > 0) this.squashT = Math.max(0, this.squashT - dt);
    for (const id of Object.keys(this.hop) as Spot['id'][]) this.hop[id] = Math.max(0, this.hop[id] - dt);
    if (this.shakePow > 0.05) this.shakePow *= Math.exp(-9 * dt); else this.shakePow = 0;

    const s = nearSpot(this.px, this.py);
    const id = s ? s.id : null;
    if (id !== this.near) { this.near = id; this.hooks.onNear(id); }

    // переход в поход
    if (this.portalT >= 0) {
      this.portalT += dt;
      if (this.portalT >= PORTAL_DELAY) { this.portalT = -1; this.hooks.onInteract('portal'); }
    }

    this.ambient(dt);
    for (const p of this.parts) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt; }
    this.parts = this.parts.filter((p) => p.t > 0);

    // камера: следит за героем с небольшим упреждением в сторону курсора — как в подземелье
    const lookX = this.mouseW ? (this.mouseW.x - this.px) * 0.12 : 0;
    const lookY = this.mouseW ? (this.mouseW.y - this.py) * 0.12 : 0;
    const ck = 1 - Math.pow(0.001, dt);
    this.cam.x += (this.px + lookX - this.cam.x) * ck;
    this.cam.y += (this.py + lookY - this.cam.y) * ck;
  }

  // фоновые эффекты: пыль в воздухе, искры над факелами и порталом, блеск кристаллов
  private ambient(dt: number) {
    const v = this.view();
    this.ambT -= dt;
    if (this.ambT <= 0) {
      this.ambT = 0.12;
      this.spawnPart({ x: v.x + rnd(0, this.VW), y: v.y + rnd(0, this.VH), vx: rnd(-3, 3), vy: rnd(-3, 1), t: rnd(2, 3.5), max: 3.5, c: '#d8c8a8', size: 1, grav: 0 });
    }
    this.flameT -= dt;
    if (this.flameT <= 0) {
      this.flameT = 0.35;
      const lx = TORCHES[Math.floor(Math.random() * TORCHES.length)];
      this.spawnPart({ x: lx + rnd(-1, 1), y: 12, vx: rnd(-4, 4), vy: rnd(-16, -8), t: 0.7, max: 0.7, c: '#ffb347', size: 1, grav: -6 });
    }
    if (Math.random() < 0.7) {
      const a = Math.random() * Math.PI * 2; const r = rnd(18, 26);
      const cx = Math.cos(a); const sy = Math.sin(a);
      this.spawnPart({ x: PORTAL.x + cx * r, y: PORTAL.y + sy * r * 0.5, vx: -cx * 12, vy: -sy * 6 - 4, t: rnd(0.6, 1), max: 1, c: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)], size: 1, grav: 0 });
    }
    if (Math.random() < 0.05) {
      const [x, y, c] = CRYSTALS[Math.floor(Math.random() * CRYSTALS.length)];
      this.spawnPart({ x: x + rnd(-2, 2), y, vx: 0, vy: -8, t: 0.9, max: 0.9, c, size: 1, grav: 0 });
    }
  }

  // вид камеры: центр на герое, но не выходит за края комнаты
  private view(): { x: number; y: number } {
    const x = this.VW >= WORLD_W ? (WORLD_W - this.VW) / 2 : clamp(this.cam.x - this.VW / 2, 0, WORLD_W - this.VW);
    const y = this.VH >= WORLD_H ? (WORLD_H - this.VH) / 2 : clamp(this.cam.y - this.VH / 2, 0, WORLD_H - this.VH);
    return { x, y };
  }

  // ------------------------------------------------------------------ рисование
  private R(x: number, y: number, w: number, h: number, c: string) {
    this.ctx.fillStyle = c; this.ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  private glow(x: number, y: number, r: number, rgb: string, a: number) {
    const c = this.ctx;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2); c.restore();
  }

  // спрайт по низу (ноги на точке), масштаб 1 — как в подземелье
  private sprite(key: string, cx: number, bottom: number, flip: boolean, frame = 0, sx = 1, sy = 1) {
    const s = SPR[key];
    if (!s) return;
    const img = s.frames[Math.min(frame, s.frames.length - 1)];
    const c = this.ctx;
    c.save();
    c.translate(Math.round(cx), Math.round(bottom));
    if (flip) c.scale(-1, 1);
    c.scale(sx, sy);
    c.drawImage(img, -s.w / 2, -s.h + s.pad);
    c.restore();
  }

  private shadowAt(x: number, y: number, w: number) {
    this.ctx.fillStyle = 'rgba(0,0,0,0.28)';
    this.ctx.fillRect(Math.round(x - w / 2), Math.round(y), w, 2);
  }

  private plant(px: number, py: number) {
    const sway = Math.round(Math.sin(this.time * 1.6 + px) * 1);
    this.glow(px, py - 16, 14, '90,220,120', 0.12);
    this.R(px - 6 + sway, py - 10, 12, 4, '#3fbf5f'); this.R(px - 9 + sway, py - 16, 6, 6, '#2e9e4a'); this.R(px + 3 + sway, py - 18, 7, 8, '#3fbf5f');
    this.R(px - 10, py - 6, 20, 10, '#8a4b2a'); this.R(px - 11, py - 6, 22, 2, '#b06a3a');
  }

  // декорации: бочки, ящики, стол, колонны с факелами, мешки, знамёна, паутина, грибы, лужа
  private drawDecor() {
    const c = this.ctx;
    const th = THEMES[0];
    const t = this.time;
    const barrel = (x: number, y: number) => {
      this.R(x, y, 10, 10, '#6b4a2a'); this.R(x + 1, y - 1, 8, 1, '#8a5a2b');
      this.R(x, y + 2, 10, 1, '#3a2a18'); this.R(x, y + 6, 10, 1, '#3a2a18');
    };
    const crate = (x: number, y: number) => {
      this.R(x, y, 14, 14, '#8a5a2b'); this.R(x, y, 14, 1, '#b07a40');
      this.R(x + 6, y, 1, 14, '#5c3a1c'); this.R(x, y + 6, 14, 1, '#5c3a1c');
    };
    barrel(40, 214); barrel(54, 222); barrel(470, 226); barrel(18, 150);
    crate(126, 210); crate(440, 212);
    // стол у стены: кружка и склянка
    this.R(180, 70, 30, 4, '#8a5a2b'); this.R(182, 74, 3, 6, '#5c3a1c'); this.R(205, 74, 3, 6, '#5c3a1c');
    this.R(186, 66, 3, 4, '#e8e8f0'); this.R(198, 65, 2, 5, '#3fbf5f');
    // колонны с факелами наверху
    for (const x of [176, 360]) {
      this.R(x, 84, 10, 50, '#4a4f78'); this.R(x - 2, 82, 14, 4, '#6b70a0'); this.R(x - 2, 130, 14, 4, '#3a3f66');
      const f = Math.sin(t * 13 + x) * 0.5 + 0.5;
      this.R(x + 4, 78 - Math.round(f), 2, 3 + Math.round(f), '#ff9a2a');
      this.glow(x + 5, 80, 26, th.glow, 0.25 + 0.05 * f);
    }
    // мешки в углу
    this.R(372, 214, 14, 10, '#7a6a4a'); this.R(374, 211, 10, 3, '#7a6a4a'); this.R(377, 210, 4, 2, '#5c4a2a');
    // знамёна на стене, между факелами
    for (const x of [132, 252, 372]) {
      this.R(x, 6, 10, 1, '#6b4a2a');
      this.R(x + 1, 7, 8, 24, '#6e2b33'); this.R(x + 1, 30, 8, 2, '#6e2b33');
      this.R(x + 4, 14, 2, 8, '#ffc83d'); this.R(x + 3, 17, 4, 2, '#ffc83d');
    }
    // паутина в углах
    c.strokeStyle = 'rgba(230,230,240,0.22)'; c.lineWidth = 1;
    for (const [x, y, sx] of [[10, 48, 1], [502, 48, -1]] as const) {
      c.beginPath();
      for (let i = 0; i < 4; i++) { c.moveTo(x, y); c.lineTo(x + sx * (4 + i * 4), y + 4 + i * 2); }
      c.stroke();
      c.beginPath(); c.arc(x, y, 6, 0, Math.PI / 2); c.stroke();
    }
    // светящиеся грибы у стены и лужа на полу
    for (const [x, y] of [[200, 232], [206, 230], [203, 236], [420, 230]]) {
      this.R(x, y - 3, 3, 2, '#b66cff'); this.R(x, y - 1, 3, 1, '#e8e0ff');
    }
    this.glow(203, 232, 12, '182,108,255', 0.15);
    c.save(); c.fillStyle = 'rgba(60,110,160,0.25)'; c.beginPath(); c.ellipse(320, 182, 14, 4, 0, 0, Math.PI * 2); c.fill(); c.restore();
  }

  // в центре — рисуем весь мир в буфер: стены, пол, мебель, жители, герой
  private drawWorld() {
    const c = this.ctx;
    const t = this.time;
    const th = THEMES[0];

    // стена с кладкой подземелья и карниз
    this.R(0, 0, WORLD_W, 46, th.mortar);
    for (let row = 0; row < 4; row++) for (let i = -1; i < WORLD_W / 16 + 1; i++) {
      this.R(i * 16 + (row % 2) * 8, row * 9 + 2, 15, 7, (i + row) % 2 ? th.brickA : th.brickB);
    }
    this.R(0, 38, WORLD_W, 8, th.rim); this.R(0, 38, WORLD_W, 1, th.top);

    // факелы на стене: мерцают и светят тёплым светом
    for (const lx of TORCHES) {
      const f = Math.sin(t * 14 + lx * 0.1) * 0.5 + 0.5;
      this.R(lx - 1, 14, 2, 8, '#2a1c10');
      this.R(lx - 3, 20, 6, 2, '#6a6a7a');
      this.R(lx - 1, 10 - Math.round(f), 3, 4 + Math.round(f), '#ff9a2a');
      this.R(lx, 11, 1, 2, '#ffe36b');
      this.glow(lx, 16, 36, th.glow, 0.3 * (0.8 + 0.2 * f));
    }

    // пол: плитки подземелья с тонкими швами
    for (let y = 46; y < WORLD_H; y += 16) for (let x = 0; x < WORLD_W; x += 16) {
      const even = ((x / 16) + (y / 16)) % 2 === 0;
      this.R(x, y, 16, 16, even ? th.floorA : th.floorB);
      this.R(x + 15, y, 1, 16, th.mortar); this.R(x, y + 15, 16, 1, th.mortar);
    }

    // круг под порталом: холодное свечение на камне
    c.save(); c.fillStyle = 'rgba(94,242,255,0.10)'; c.beginPath(); c.ellipse(PORTAL.x, PORTAL.y + 2, 32, 15, 0, 0, Math.PI * 2); c.fill(); c.restore();

    // ковёр от входа к центру: приглушённый красный с золотой каймой
    this.R(230, 150, 52, 106, '#5a2330');
    this.R(230, 150, 52, 2, '#8a6a2a'); this.R(230, 150, 2, 106, '#8a6a2a'); this.R(280, 150, 2, 106, '#8a6a2a');
    for (let y = 156; y < WORLD_H - 6; y += 10) for (let x = 236; x < 276; x += 10) this.R(x + ((y / 10) % 2) * 5, y, 3, 3, '#7a3040');

    // книжный шкаф с цветными корешками
    this.R(8, 56, 24, 48, '#6b4a2a');
    const bookCols = ['#c0392b', '#2e86de', '#ffc83d', '#3fbf5f', '#8e44ad', '#f4e6c1'];
    [64, 80, 96].forEach((sy, si) => {
      let bx = 10;
      for (let i = 0; bx < 30; i++) {
        const bw = 2 + ((i * 7 + si * 3) % 3);
        this.R(bx, sy - 10, bw, 10, bookCols[(i + si) % bookCols.length]);
        bx += bw + 1;
      }
      this.R(8, sy, 24, 1, '#3a2a18');
    });

    // горшки с растениями: листья покачиваются
    this.plant(18, 196);
    this.plant(494, 196);

    this.drawDecor();

    // кристаллы: пульсируют и светятся
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
    this.glow(481, 160, 22, '94,242,255', 0.2 + 0.12 * pulse);
    this.glow(481, 146, 14, '255,106,213', 0.14 + 0.08 * pulse);
    const cr = (x: number, y: number, col: string) => { this.R(x, y - 6, 3, 1, col); this.R(x - 1, y - 5, 5, 4, col); this.R(x, y - 1, 3, 1, col); };
    for (const [x, y, col] of CRYSTALS) cr(x, y, col);

    // колонна у центра
    this.R(296, 80, 12, 40, '#4a4f78'); this.R(294, 78, 16, 4, '#6b70a0'); this.R(294, 118, 16, 12, '#3a3f66');

    // портал: три вращающихся кольца и свечение
    const pr = 0.7 + 0.3 * Math.sin(t * 3);
    this.glow(PORTAL.x, PORTAL.y, 46, '182,108,255', 0.5 * pr);
    this.glow(PORTAL.x, PORTAL.y, 26, '94,242,255', 0.35);
    c.save();
    c.translate(PORTAL.x, PORTAL.y);
    const rings: [number, number, string, number][] = [[22, 11, '#b66cff', 1], [16, 8, '#5ef2ff', -1.6], [10, 5, '#ffffff', 2.4]];
    for (const [rx, ry, col, sp] of rings) {
      c.save();
      c.rotate(t * sp * 0.5);
      c.strokeStyle = col; c.lineWidth = 2;
      c.setLineDash([4, 3]); c.lineDashOffset = -t * 10 * sp;
      c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); c.stroke();
      c.restore();
    }
    c.fillStyle = 'rgba(40,10,70,0.85)';
    c.beginPath(); c.ellipse(0, 0, 9, 4.5, 0, 0, Math.PI * 2); c.fill();
    c.restore();

    // торговка за прилавком: рисуем до прилавка, прилавок перекрывает ноги; покачивается и подпрыгивает
    const mHop = Math.sin(Math.min(1, this.hop.merchant / 0.45) * Math.PI) * 4;
    this.glow(96, 110, 30, '255,200,120', 0.15);
    this.sprite('n_merchant', 96, 120 + Math.sin(t * 2) * 0.6 - mHop, false);

    // прилавок: доски и товар сверху
    this.R(40, 118, 112, 14, '#8a5a2b');
    this.R(40, 118, 112, 2, '#b07a40');
    for (let x = 44; x < 152; x += 8) this.R(x, 122, 1, 10, '#6b4a2a');
    [[44, '#e0463f'], [58, '#2e86de'], [72, '#3fbf5f'], [120, '#ffc83d'], [134, '#8e44ad'], [146, '#5ef2ff']].forEach(([gx, col]) => {
      this.R(gx as number, 110, 5, 8, col as string); this.R((gx as number) + 1, 108, 3, 2, '#e8e8f0');
    });

    // навес с полосками и вывеска
    for (let x = 36; x < 158; x += 8) {
      this.R(x, 66, 8, 12, (x / 8) % 2 ? '#6e2b33' : '#8d8fa8');
      this.R(x + 1, 78, 6, 2, (x / 8) % 2 ? '#6e2b33' : '#8d8fa8');
    }
    this.R(36, 66, 122, 1, '#2a1518'); this.R(36, 80, 122, 1, '#2a1518');
    this.R(36, 96, 4, 22, '#6b4a2a'); this.R(154, 96, 4, 22, '#6b4a2a');
    this.R(60, 58, 72, 9, '#14172a'); 
    // доска квестов со свитками
    this.R(40, 150, 4, 22, '#6b4a2a'); this.R(70, 150, 4, 22, '#6b4a2a');
    this.R(40, 150, 34, 16, '#8b5e34'); this.R(41, 151, 32, 14, '#5c3a1c');
    [[44, 153], [56, 154], [64, 152]].forEach(([qx, qy]) => {
      this.R(qx, qy, 8, 9, '#f4e6c1'); this.R(qx + 3, qy + 1, 2, 2, '#c0392b');
    });
    this.R(52, 157, 1, 4, '#f4e6c1');

    // старейшина у доски: магический круг пульсирует под ним
    const cp = 0.5 + 0.5 * Math.sin(t * 2.5);
    const eHop = Math.sin(Math.min(1, this.hop.elder / 0.45) * Math.PI) * 4;
    c.save(); c.strokeStyle = `rgba(182,108,255,${0.4 + 0.3 * cp})`; c.lineWidth = 1;
    c.beginPath(); c.ellipse(100, 190, 14 + cp * 2, 5 + cp, 0, 0, Math.PI * 2); c.stroke(); c.restore();
    this.sprite('n_elder', 100, 190 + Math.sin(t * 2 + 1) * 0.5 - eHop, false);

    // жители комнаты: стоят, покачиваются и смотрят в сторону
    for (const n of LOBBY_NPCS) {
      const bob = Math.sin(t * 2 + n.phase) * 0.5;
      this.shadowAt(n.x, n.y + 1, 12);
      this.sprite(n.key, n.x, n.y + bob, n.flip);
    }

    // кузнец-оружейник: выдаёт снаряжение, подпрыгивает при разговоре, как старейшина
    const sHop = Math.sin(Math.min(1, this.hop.smith / 0.45) * Math.PI) * 4;
    const sp = 0.5 + 0.5 * Math.sin(t * 2.5 + 2);
    c.save(); c.strokeStyle = `rgba(255,200,61,${0.35 + 0.3 * sp})`; c.lineWidth = 1;
    c.beginPath(); c.ellipse(420, 190, 14 + sp * 2, 5 + sp, 0, 0, Math.PI * 2); c.stroke(); c.restore();
    this.glow(420, 178, 18, '255,200,90', 0.12 + 0.06 * sp);
    this.sprite('n_smith', 420, 184 + Math.sin(t * 2 + 2) * 0.5 - sHop, true);

    // новогодний декор: гирлянда на стене, ёлка с огоньками, подарки
    for (let x = 146; x <= 366; x += 4) {
      const sag = Math.sin(((x - 146) / 220) * Math.PI) * 3;
      const on = Math.floor(t * 3 + x / 8) % 3;
      this.R(x, 38 + Math.round(sag), 2, 2, ['#ff3b3b', '#ffc83d', '#5ef2ff'][on]);
    }
    // ёлка: ярусы, звезда сверху, мигающие огоньки
    const tb = 184;
    for (let y = tb; y < 212; y++) {
      const half = Math.floor((y - tb) / 3) + 1;
      this.R(157 - half, y, half * 2 + 1, 1, (y - tb) % 6 < 3 ? '#1f5a3a' : '#2b7a4b');
    }
    this.R(155, 210, 5, 3, '#5c3a1c');
    this.R(156, 180, 3, 3, '#ffe36b');
    const blink = Math.floor(t * 2.5);
    for (const [dx, dy, col] of [[-3, 190, '#ff3b3b'], [2, 196, '#ffc83d'], [-5, 202, '#5ef2ff'], [4, 206, '#ff3b3b'], [-1, 194, '#ffc83d']] as const) {
      if ((blink + dy) % 2 === 0) this.R(157 + dx, dy, 1, 1, col);
    }
    this.glow(157, 196, 22, '255,220,120', 0.08 + 0.04 * Math.sin(t * 2.5));
    // подарки: коробки с лентой
    const gift = (x: number, y: number, w: number, h: number, c: string) => {
      this.R(x, y, w, h, c); this.R(x + Math.floor(w / 2), y, 1, h, '#ffe36b'); this.R(x, y + Math.floor(h / 2), w, 1, '#ffe36b');
    };
    gift(296, 216, 8, 7, '#b3262e'); gift(302, 218, 6, 5, '#2f7a4a');

    // сундук с бойцами: тёплое свечение, крышка, замок
    const cgl = 0.5 + 0.5 * Math.sin(t * 3);
    this.glow(237, 106, 16, '255,200,90', 0.1 + 0.08 * cgl);
    this.R(228, 104, 18, 8, '#6b3f1d'); this.R(228, 104, 18, 1, '#9a6230');
    this.R(228, 100, 18, 4, '#7a4a22'); this.R(228, 100, 18, 1, '#a86a32');
    this.R(236, 103, 2, 3, '#ffc83d');

    // колесо фортуны: медленно крутится, приглушённые сегменты, указатель сверху
    const wx = 330; const wy = 190; const wr = 11; const wa = t * 0.5;
    this.glow(wx, wy, 18, '182,108,255', 0.1);
    c.save(); c.translate(wx, wy);
    const segs = ['#6e2b4a', '#7a5a22', '#24606a', '#4a2a72', '#2e5a2e', '#6a2a2a', '#2a4a7a', '#8a8a92'];
    for (let i = 0; i < segs.length; i++) {
      c.fillStyle = segs[i]; c.beginPath(); c.moveTo(0, 0);
      c.arc(0, 0, wr, wa + i * Math.PI / 4, wa + (i + 1) * Math.PI / 4); c.closePath(); c.fill();
    }
    c.strokeStyle = '#1a1420'; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, wr, 0, Math.PI * 2); c.stroke();
    c.restore();
    c.fillStyle = '#ffe36b'; c.beginPath(); c.moveTo(wx - 3, wy - wr - 1); c.lineTo(wx + 3, wy - wr - 1); c.lineTo(wx, wy - wr + 3); c.closePath(); c.fill();
    this.R(wx - 1, wy + wr, 2, 6, '#3a2a18'); this.R(wx - 6, wy + wr + 5, 12, 2, '#2a2018');

    // герой: походка — покачивание, сжатие на шаге, дыхание в покое
    const b = this.walkBlend;
    const phase = this.walkPhase * Math.PI;
    let bob = -Math.abs(Math.sin(phase)) * b * 1.2;
    if (b < 0.08) bob += Math.max(0, Math.sin(this.idleT * 2.6)) * (this.idleT > 0.6 ? 0.5 : 0) * (1 - b * 12 > 0 ? 1 - b * 12 : 0);
    const squash = this.squashT > 0 ? this.squashT / 0.12 : 0;
    const sx = 1 + 0.12 * squash;
    const sy = 1 - 0.12 * squash - 0.04 * b * Math.abs(Math.sin(phase));
    const frame = this.moving ? [1, 3, 2, 3][Math.floor(this.walkPhase * 2) % 4] : 0;
    this.shadowAt(this.px, this.py + 7, 12);
    this.sprite(`h_${this.hero}`, this.px, this.py + 6 + bob, this.face < 0, frame, sx, sy);
    if (this.companion) {
      const a = t * 2.2;
      const cx = this.px + Math.cos(a) * 12;
      const cy = this.py - 6 + Math.sin(a * 2) * 2 + bob;
      if (this.companion === 'wisp') this.glow(cx, cy, 10, '255,210,90', 0.5);
      this.sprite(`c_${this.companion}`, cx, cy + 4, Math.cos(a) < 0);
    }
  }

  // мрак как в походе: комната затемнена, а вокруг огней, портала, жителей, сундука и героя свет
  private applyDark() {
    const d = this.darkCtx;
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, WORLD_W, WORLD_H);
    d.fillStyle = 'rgba(4,4,18,0.5)';
    d.fillRect(0, 0, WORLD_W, WORLD_H);
    d.globalCompositeOperation = 'destination-out';
    const holes: [number, number, number][] = [
      ...TORCHES.map((x): [number, number, number] => [x, 22, 56]),
      [PORTAL.x, PORTAL.y, 62],
      [181, 80, 34], [365, 80, 34],
      [this.px, this.py - 6, 34],
      [96, 118, 36], [100, 176, 36], [420, 178, 30], [481, 160, 30], [18, 190, 24], [494, 190, 24],
      ...LOBBY_NPCS.map((n): [number, number, number] => [n.x, n.y - 6, 26]),
    ];
    for (const [x, y, r] of holes) {
      const g = d.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g; d.fillRect(x - r, y - r, r * 2, r * 2);
    }
    d.globalCompositeOperation = 'source-over';
    this.ctx.drawImage(this.darkCv, 0, 0);
  }

  // искорки и пыль поверх мрака, кольцо у объекта и подсказка
  private drawOverlay() {
    const c = this.ctx;
    for (const p of this.parts) {
      c.globalAlpha = Math.min(1, (p.t / p.max) * 1.5);
      this.R(p.x, p.y, p.size, p.size, p.c);
    }
    c.globalAlpha = 1;

    const s = this.near ? LOBBY_SPOTS.find((x) => x.id === this.near)! : null;
    if (s) {
      // кольцо под объектом пульсирует — видно, с чем можно взаимодействовать
      const pu = 0.5 + 0.5 * Math.sin(this.time * 5);
      const rx = s.r * 0.5 + pu * 2;
      c.save(); c.strokeStyle = `rgba(255,200,61,${0.5 + 0.3 * pu})`; c.lineWidth = 1;
      c.setLineDash([3, 3]); c.beginPath(); c.ellipse(s.x, s.y + 4, rx, rx * 0.4, 0, 0, Math.PI * 2); c.stroke(); c.restore();

    }
  }

  // мир -> CSS-пиксели экрана (как в draw: та же смещающая логика)
  private toScreen(x: number, y: number) {
    const v = this.view();
    const ox = this.VW >= WORLD_W ? Math.floor((this.VW - WORLD_W) / 2) : Math.round(clamp(v.x, 0, WORLD_W - this.VW));
    const oy = this.VH >= WORLD_H ? Math.floor((this.VH - WORLD_H) / 2) : Math.round(clamp(v.y, 0, WORLD_H - this.VH));
    const vx = this.VW >= WORLD_W ? x + ox : x - ox;
    const vy = this.VH >= WORLD_H ? y + oy : y - oy;
    return { x: vx * (window.innerWidth / this.VW), y: vy * (window.innerHeight / this.VH) };
  }

  private frame(): LobbyFrame {
    const s = this.near ? LOBBY_SPOTS.find((x) => x.id === this.near)! : null;
    const prompt = s ? { text: t(s.prompt), ...this.toScreen(s.x, PROMPT_Y[s.id]) } : null;
    const labels = LOBBY_LABELS.map((l) => ({ text: t(l.text), color: l.color, ...this.toScreen(l.x, l.y) }));
    return { prompt, labels };
  }

  private draw() {
    const v = this.view();
    // тряска: та же функция шума, что и в подземелье
    const a = this.shakePow * 1.25;
    const shX = (Math.sin(this.time * 71) * 0.6 + Math.sin(this.time * 133 + 1.7) * 0.4) * a;
    const shY = (Math.sin(this.time * 89 + 0.6) * 0.6 + Math.sin(this.time * 151 + 2.9) * 0.4) * a;
    const ox = Math.round(clamp(v.x + shX, 0, Math.max(0, WORLD_W - this.VW)));
    const oy = Math.round(clamp(v.y + shY, 0, Math.max(0, WORLD_H - this.VH)));

    // 1) мир -> буфер, затем мрак и искорки
    this.ctx = this.bufCtx;
    this.drawWorld();
    this.applyDark();
    this.drawOverlay();

    // 2) вид камеры -> экран
    const s = this.screen;
    this.ctx = s;
    if (this.VW >= WORLD_W || this.VH >= WORLD_H) {
      s.fillStyle = '#0a0a12'; s.fillRect(0, 0, this.VW, this.VH);
      s.drawImage(this.buf, Math.floor((this.VW - WORLD_W) / 2), Math.floor((this.VH - WORLD_H) / 2));
    } else {
      s.drawImage(this.buf, ox, oy, this.VW, this.VH, 0, 0, this.VW, this.VH);
    }
    this.hooks.onFrame?.(this.frame());

    // 3) переход в поход: вспышка
    if (this.portalT >= 0) {
      s.fillStyle = `rgba(255,255,255,${clamp(this.portalT / PORTAL_DELAY, 0, 1) * 0.9})`;
      s.fillRect(0, 0, this.VW, this.VH);
    }
  }
}
