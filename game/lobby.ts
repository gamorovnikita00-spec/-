// Лобби — отдельная комната, по которой герой ходит. Здесь торговка за прилавком,
// старейшина у доски квестов, сундук снаряжения и портал в поход.
import { initSprites, SPR, THEMES } from './sprites';

export const LW = 384; // логическая ширина комнаты (пиксели)
export const LH = 224; // логическая высота

export interface Box { x: number; y: number; w: number; h: number }

// Стены и мебель: в них герой не проходит
export const LOBBY_SOLIDS: Box[] = [
  { x: 8, y: 56, w: 24, h: 48 },   // книжный шкаф
  { x: 40, y: 118, w: 112, h: 14 }, // прилавок торговки
  { x: 40, y: 150, w: 34, h: 22 }, // доска квестов
  { x: 92, y: 184, w: 16, h: 8 },  // ноги старейшины
  { x: 262, y: 172, w: 22, h: 18 }, // сундук снаряжения
  { x: 352, y: 140, w: 18, h: 24 }, // кристаллы
  { x: 8, y: 196, w: 20, h: 18 },  // горшок с цветком
  { x: 354, y: 196, w: 20, h: 18 }, // второй горшок
];

// Границы, по которым можно ходить (внутри стен)
export const LOBBY_BOUNDS = { x0: 10, y0: 48, x1: 374, y1: 212 };
export const LOBBY_SPAWN = { x: 192, y: 196 };

// Точки взаимодействия: рядом с ними появляется подсказка и работает E / клик
export interface Spot { id: 'merchant' | 'elder' | 'chest' | 'portal'; x: number; y: number; r: number; prompt: string }
export const LOBBY_SPOTS: Spot[] = [
  { id: 'merchant', x: 96, y: 118, r: 30, prompt: 'E — торговля' },
  { id: 'elder', x: 100, y: 176, r: 30, prompt: 'E — квесты' },
  { id: 'chest', x: 273, y: 170, r: 28, prompt: 'E — снаряжение' },
  { id: 'portal', x: 318, y: 98, r: 34, prompt: 'E — в поход' },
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

// ------------------------------------------------------------------ сцена
export interface LobbyHooks {
  onInteract: (id: Spot['id']) => void;
  onNear: (id: Spot['id'] | null) => void;
}

interface Spark { x: number; y: number; vy: number; t: number; c: string }
const SPARK_COLORS = ['#ffe36b', '#ff6ad5', '#5ef2ff', '#b66cff', '#ffffff'];
const WALK_SPEED = 62;
// высота подсказки над каждым объектом (чтобы не перекрывать персонажей)
const PROMPT_Y: Record<Spot['id'], number> = { merchant: 136, elder: 150, chest: 150, portal: 112 };

export class LobbyScene {
  px = LOBBY_SPAWN.x; py = LOBBY_SPAWN.y;
  face = 1;
  moving = false;
  time = 0;
  enabled = true;
  near: Spot['id'] | null = null;
  private keys = new Set<string>();
  private target: { x: number; y: number; spot: Spot['id'] | null } | null = null;
  private sparks: Spark[] = [];
  private sparkT = 0;
  private raf = 0;
  private last = 0;
  private running = false;
  private hero: string;
  private companion: string | null;
  private ctx: CanvasRenderingContext2D;
  private buf: HTMLCanvasElement;
  private bufCtx: CanvasRenderingContext2D;
  private darkCv: HTMLCanvasElement;
  private darkCtx: CanvasRenderingContext2D;

  constructor(private cv: HTMLCanvasElement, private hooks: LobbyHooks, hero: string, companion: string | null) {
    this.hero = hero; this.companion = companion;
    cv.width = LW; cv.height = LH;
    this.ctx = cv.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
    this.buf = document.createElement('canvas'); this.buf.width = LW; this.buf.height = LH;
    this.bufCtx = this.buf.getContext('2d')!; this.bufCtx.imageSmoothingEnabled = false;
    this.darkCv = document.createElement('canvas'); this.darkCv.width = LW; this.darkCv.height = LH;
    this.darkCtx = this.darkCv.getContext('2d')!;
    initSprites();
  }

  setLoadout(hero: string, companion: string | null) { this.hero = hero; this.companion = companion; }

  start() {
    if (this.running) return;
    this.running = true;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clearKeys);
    this.cv.addEventListener('pointerdown', this.onPointer);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clearKeys);
    this.cv.removeEventListener('pointerdown', this.onPointer);
  }

  setEnabled(v: boolean) {
    this.enabled = v;
    if (!v) { this.keys.clear(); this.target = null; this.moving = false; }
  }

  private clearKeys = () => { this.keys.clear(); };

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.enabled) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { this.keys.add(k); this.target = null; e.preventDefault(); }
    if (k === 'e' || k === 'enter') {
      const s = nearSpot(this.px, this.py);
      if (s) this.hooks.onInteract(s.id);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.key.toLowerCase()); };

  // клик / касание: идём к точке, а когда дошли — срабатывает взаимодействие
  private onPointer = (e: PointerEvent) => {
    if (!this.enabled) return;
    const r = this.cv.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * LW;
    const y = ((e.clientY - r.top) / r.height) * LH;
    const spot = LOBBY_SPOTS.find((s) => Math.hypot(x - s.x, y - s.y) < s.r + 4);
    this.target = spot ? { x: spot.x, y: spot.y + 14, spot: spot.id } : { x: Math.min(LOBBY_BOUNDS.x1 - 4, Math.max(LOBBY_BOUNDS.x0 + 4, x)), y: Math.min(LOBBY_BOUNDS.y1 - 3, Math.max(LOBBY_BOUNDS.y0 + 3, y)), spot: null };
  };

  private loop = (t: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    this.update(dt);
    this.draw();
    this.raf = requestAnimationFrame(this.loop);
  };

  private move(dx: number, dy: number) {
    if (dx && canStand(this.px + dx, this.py)) this.px += dx;
    if (dy && canStand(this.px, this.py + dy)) this.py += dy;
  }

  update(dt: number) {
    this.time += dt;
    let dx = 0; let dy = 0;
    if (this.enabled) {
      if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;
      if (this.keys.has('w') || this.keys.has('arrowup')) dy -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) dy += 1;
      if (!dx && !dy && this.target) {
        const tx = this.target.x - this.px; const ty = this.target.y - this.py;
        const d = Math.hypot(tx, ty);
        if (d < 2) {
          const id = this.target.spot; this.target = null;
          if (id) this.hooks.onInteract(id);
        } else { dx = tx / d; dy = ty / d; }
      }
    }
    const len = Math.hypot(dx, dy) || 1;
    const step = WALK_SPEED * dt;
    this.moving = !!(dx || dy);
    if (dx) this.face = dx > 0 ? 1 : -1;
    this.move((dx / len) * step, 0);
    this.move(0, (dy / len) * step);

    const s = nearSpot(this.px, this.py);
    const id = s ? s.id : null;
    if (id !== this.near) { this.near = id; this.hooks.onNear(id); }

    // искорки: у портала гуще, по всей комнате — редко
    this.sparkT -= dt;
    if (this.sparkT <= 0) {
      this.sparkT = 0.12;
      const portal = Math.random() < 0.6;
      this.sparks.push({
        x: portal ? 318 + (Math.random() - 0.5) * 50 : 10 + Math.random() * 364,
        y: portal ? 98 + (Math.random() - 0.5) * 30 : 60 + Math.random() * 150,
        vy: -6 - Math.random() * 10, t: 1.2 + Math.random() * 0.6,
        c: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
      });
    }
    for (const sp of this.sparks) { sp.t -= dt; sp.y += sp.vy * dt; }
    this.sparks = this.sparks.filter((sp) => sp.t > 0);
    if (this.sparks.length > 80) this.sparks.splice(0, this.sparks.length - 80);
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

  private sprite(key: string, cx: number, bottom: number, scale: number, flip: boolean, frame = 0) {
    const s = SPR[key];
    if (!s) return;
    const img = s.frames[Math.min(frame, s.frames.length - 1)];
    const c = this.ctx;
    c.save();
    c.translate(Math.round(cx), Math.round(bottom));
    if (flip) c.scale(-1, 1);
    c.scale(scale, scale);
    c.drawImage(img, -s.w / 2, -s.h + s.pad);
    c.restore();
  }

  private draw() {
    const main = this.ctx;
    this.ctx = this.bufCtx;
    this.drawRoom();
    this.applyDark();
    this.ctx = main;
    main.drawImage(this.buf, 0, 0);
    this.drawOverlay();
  }

  // мрак как в походе: комната затемнена, а вокруг факелов, портала, жителей и героя свет
  private applyDark() {
    const d = this.darkCtx;
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, LW, LH);
    d.fillStyle = 'rgba(4,4,18,0.5)';
    d.fillRect(0, 0, LW, LH);
    d.globalCompositeOperation = 'destination-out';
    const holes: [number, number, number][] = [
      [72, 22, 56], [192, 22, 56], [312, 22, 56], [318, 98, 62],
      [this.px, this.py - 6, 34], [96, 118, 36], [100, 180, 36], [273, 178, 28],
    ];
    for (const [x, y, r] of holes) {
      const g = d.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g; d.fillRect(x - r, y - r, r * 2, r * 2);
    }
    d.globalCompositeOperation = 'source-over';
    this.ctx.drawImage(this.darkCv, 0, 0);
  }

  // искорки и подсказка рисуются поверх затемнения, чтобы оставаться яркими
  private drawOverlay() {
    const c = this.ctx;
    // искорки
    for (const sp of this.sparks) {
      c.globalAlpha = Math.min(1, sp.t * 1.5);
      this.R(sp.x, sp.y, 1, 1, sp.c);
      c.globalAlpha = 1;
    }

    // подсказка рядом с объектом (над ним, в свободном месте)
    if (this.near) {
      const s = LOBBY_SPOTS.find((x) => x.id === this.near)!;
      const yy = PROMPT_Y[s.id];
      c.font = '8px "Press Start 2P", monospace';
      const w = c.measureText(s.prompt).width + 10;
      const bx = Math.round(s.x - w / 2);
      this.R(bx, yy, w, 13, '#0a0b16');
      this.R(bx, yy, w, 1, '#ffc83d'); this.R(bx, yy + 12, w, 1, '#ffc83d');
      c.fillStyle = '#fff7c2'; c.textAlign = 'left';
      c.fillText(s.prompt, bx + 5, yy + 9);
    }
  }

  private drawRoom() {
    const c = this.ctx;
    const t = this.time;
    // (комната)

    // стены и пол — те же цвета, что у первого этажа подземелья
    const th = THEMES[0];
    this.R(0, 0, LW, 46, th.mortar);
    for (let row = 0; row < 4; row++) for (let i = -1; i < LW / 16 + 1; i++) {
      this.R(i * 16 + (row % 2) * 8, row * 9 + 2, 15, 7, (i + row) % 2 ? th.brickA : th.brickB);
    }
    this.R(0, 38, LW, 8, th.rim); this.R(0, 38, LW, 1, th.top);
    // факелы на стене: тёплый свет, мерцают, как в походе
    [72, 192, 312].forEach((lx) => {
      const f = Math.sin(t * 14 + lx * 0.1) * 0.5 + 0.5;
      this.R(lx - 1, 14, 2, 8, '#2a1c10');
      this.R(lx - 3, 20, 6, 2, '#6a6a7a');
      this.R(lx - 1, 10 - Math.round(f), 3, 4 + Math.round(f), '#ff9a2a');
      this.R(lx, 11, 1, 2, '#ffe36b');
      this.glow(lx, 16, 36, th.glow, 0.3 * (0.8 + 0.2 * f));
    });
    // пол: плитки подземелья с тонкими швами
    for (let y = 46; y < LH; y += 16) {
      for (let x = 0; x < LW; x += 16) {
        const even = ((x / 16) + (y / 16)) % 2 === 0;
        this.R(x, y, 16, 16, even ? th.floorA : th.floorB);
        this.R(x + 15, y, 1, 16, th.mortar); this.R(x, y + 15, 16, 1, th.mortar);
      }
    }
    // круг под порталом: тёмный камень с холодным свечением
    c.save(); c.fillStyle = 'rgba(94,242,255,0.10)'; c.beginPath(); c.ellipse(318, 100, 32, 15, 0, 0, Math.PI * 2); c.fill(); c.restore();
    // ковёр от двери к центру: приглушённый красный с золотой каймой
    this.R(166, 150, 52, 74, '#5a2330');
    this.R(166, 150, 52, 2, '#8a6a2a'); this.R(166, 150, 2, 74, '#8a6a2a'); this.R(216, 150, 2, 74, '#8a6a2a');
    for (let y = 156; y < LH - 6; y += 10) for (let x = 172; x < 212; x += 10) this.R(x + ((y / 10) % 2) * 5, y, 3, 3, '#7a3040');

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

    // горшки с растениями
    [[18, 196], [364, 196]].forEach(([px, py]) => {
      this.glow(px, py - 16, 14, '90,220,120', 0.12);
      this.R(px - 6, py - 10, 12, 4, '#3fbf5f'); this.R(px - 9, py - 16, 6, 6, '#2e9e4a'); this.R(px + 3, py - 18, 7, 8, '#3fbf5f');
      this.R(px - 10, py - 6, 20, 10, '#8a4b2a'); this.R(px - 11, py - 6, 22, 2, '#b06a3a');
    });

    // кристаллы: розовые и голубые, светятся
    this.glow(361, 150, 22, '94,242,255', 0.25);
    this.glow(361, 138, 14, '255,106,213', 0.2);
    const cr = (x: number, y: number, col: string) => { this.R(x, y - 6, 3, 1, col); this.R(x - 1, y - 5, 5, 4, col); this.R(x, y - 1, 3, 1, col); };
    cr(354, 170, '#5ef2ff'); cr(364, 166, '#ff6ad5'); cr(358, 152, '#ff6ad5'); cr(369, 176, '#5ef2ff');

    // портал: три вращающихся кольца и свечение
    const pr = 0.7 + 0.3 * Math.sin(t * 3);
    this.glow(318, 98, 46, '182,108,255', 0.5 * pr);
    this.glow(318, 98, 26, '94,242,255', 0.35);
    c.save();
    c.translate(318, 98);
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
    c.font = '8px "Press Start 2P", monospace'; c.textAlign = 'center';
    c.fillStyle = '#000'; c.fillText('ПОРТАЛ', 319, 62); c.fillStyle = '#e0c0ff'; c.fillText('ПОРТАЛ', 318, 61);

    // торговка за прилавком: рисуем её до прилавка — прилавок перекрывает ноги
    this.glow(96, 110, 30, '255,200,120', 0.15);
    this.sprite('n_merchant', 96, 120 + Math.round(Math.sin(t * 2) * 0.5), 2, false);

    // прилавок: доски и товар сверху
    this.R(40, 118, 112, 14, '#8a5a2b');
    this.R(40, 118, 112, 2, '#b07a40');
    for (let x = 44; x < 152; x += 8) this.R(x, 122, 1, 10, '#6b4a2a');
    [[44, '#e0463f'], [58, '#2e86de'], [72, '#3fbf5f'], [120, '#ffc83d'], [134, '#8e44ad'], [146, '#5ef2ff']].forEach(([gx, col]) => {
      this.R(gx as number, 110, 5, 8, col as string); this.R((gx as number) + 1, 108, 3, 2, '#e8e8f0');
    });

    // навес с полосками и бахромой
    for (let x = 36; x < 158; x += 8) {
      this.R(x, 66, 8, 12, (x / 8) % 2 ? '#6e2b33' : '#8d8fa8');
      this.R(x + 1, 78, 6, 2, (x / 8) % 2 ? '#6e2b33' : '#8d8fa8');
    }
    this.R(36, 66, 122, 1, '#2a1518');
    this.R(36, 80, 122, 1, '#2a1518');
    this.R(36, 96, 4, 22, '#6b4a2a'); this.R(154, 96, 4, 22, '#6b4a2a');
    this.R(60, 58, 72, 9, '#14172a'); c.font = '7px "Press Start 2P", monospace'; c.fillStyle = '#ffc83d'; c.textAlign = 'center';
    c.fillText('ЛАВКА', 96, 65);

    // доска квестов со свитками, старейшина у доски
    this.R(40, 150, 4, 22, '#6b4a2a'); this.R(70, 150, 4, 22, '#6b4a2a');
    this.R(40, 150, 34, 16, '#8b5e34'); this.R(41, 151, 32, 14, '#5c3a1c');
    [[44, 153], [56, 154], [64, 152]].forEach(([qx, qy]) => {
      this.R(qx, qy, 8, 9, '#f4e6c1'); this.R(qx + 3, qy + 1, 2, 2, '#c0392b');
    });
    this.R(52, 157, 1, 4, '#f4e6c1');
    // магический круг под старейшиной
    const cp = 0.5 + 0.5 * Math.sin(t * 2.5);
    c.save(); c.strokeStyle = `rgba(182,108,255,${0.4 + 0.3 * cp})`; c.lineWidth = 1;
    c.beginPath(); c.ellipse(100, 190, 14 + cp * 2, 5 + cp, 0, 0, Math.PI * 2); c.stroke(); c.restore();
    this.sprite('n_elder', 100, 190 + Math.round(Math.sin(t * 2 + 1) * 0.5), 2, false);

    // сундук снаряжения
    this.R(262, 178, 22, 12, '#8a5a2b');
    this.R(262, 172, 22, 7, '#b07a40');
    this.R(262, 178, 22, 1, '#ffc83d'); this.R(272, 172, 2, 18, '#ffc83d');
    this.R(271, 181, 4, 3, '#ffe36b');
    this.glow(273, 180, 16, '255,200,90', 0.12);

    // герой и компаньон (рисуются по порядку Y)
    const frame = this.moving ? [1, 3, 2, 3][Math.floor(t * 8) % 4] : 0;
    this.sprite(`h_${this.hero}`, this.px, this.py + 6, 2, this.face < 0, frame);
    if (this.companion) {
      const a = t * 2.2;
      const cx = this.px + Math.cos(a) * 12;
      const cy = this.py - 6 + Math.sin(a * 2) * 2;
      if (this.companion === 'wisp') this.glow(cx, cy, 10, '255,210,90', 0.5);
      this.sprite(`c_${this.companion}`, cx, cy + 4, 2, Math.cos(a) < 0);
    }
  }
}
