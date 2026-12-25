import { generateLevel, type Level, type Room } from './level';
import { PHASE_TALK } from './dialog';

// длительность вступления и концовки кат-сцены смены фазы, с
const CUT_INTRO = 0.6;
const CUT_OUTRO = 0.9;
import { renderMap, initSprites, paintDecal, THEMES, T } from './sprites';
import { ENEMIES, SPAWNABLE } from './enemies';
import { WEAPON_BY_ID, mkWeapon, rollWeapon, type WeaponDef, type WeaponInst } from './weapons';
import { HEROES, PERKS, WEAPON_BUFFS, type Perk } from './heroes';
import { COSMETIC_BY_ID } from './cosmetics';
import { runAI, FINAL_PHASE_NAMES } from './ai';
import { adminCheats, type Cheats } from './admin';
import { drawGame } from './render';
import { sfx, initAudio, setMusic, musicTick } from './audio';
import { getSettings } from './settings';
import { COMPANION_BY_ID } from './companions';
import type { Bullet, Chest, CutScene, Enemy, Fx, FloatText, HeroDef, Particle, Pickup, Player, Prop, Turret, WeaponDrop } from './types';
import { t as tr } from './i18n';

export interface Stats { kills: number; coins: number; time: number; sparks: number; floor: number; hero: string; best: number; streak: number; killsBy: Record<string, number> }
export interface Callbacks {
  onDead: (s: Stats) => void;
  onWin: (s: Stats) => void;
  onPerks: (p: Perk[]) => void;
  onPause: (p: boolean) => void;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const rndi = (a: number, b: number) => Math.floor(rnd(a, b + 1));
// боссы идут по кругу: по одному на этаж, после четвёртого снова с начала
const BOSS_ORDER = ['slimeKing', 'lich', 'boneKing', 'ogreTyrant'];
// испытание: сколько секунд нужно продержаться в комнате с волнами
const TRIAL_TIME = 30;
// на последнем этаже (WIN_FLOOR) ждёт финальный босс
const ENEMY_COLORS: Record<string, string> = {
  finalBoss: '#ff7a2a',
  goblinBrute: '#74c452', bloodBat: '#b0203a', frostMage: '#7fdcff', boneArcher: '#f0ebdc', boarTusker: '#a0703a', ogreGuard: '#8a6a3a', boneKing: '#f0ebdc', ogreTyrant: '#8a5a2a',
  goblin: '#74c452', archer: '#74c452', slime: '#5fd36b', slimeS: '#5fd36b', bat: '#8a45b8', skeleton: '#f0ebdc', bomber: '#4b5070',
  boar: '#9a6440', mage: '#8a1f3d', turret: '#8791ad', ogre: '#8fa05c', slimeKing: '#5fd36b', lich: '#5a36a0',
};
export const WIN_FLOOR = 6;

export class Game {
  cv: HTMLCanvasElement; ctx: CanvasRenderingContext2D;
  ui: HTMLCanvasElement; uctx: CanvasRenderingContext2D;
  S = 3; W = 400; H = 225;
  keys = new Set<string>();
  mouse = { x: 0, y: 0, down: false };
  touch = {
    on: false, moveId: -1, mox: 0, moy: 0, mx: 0, my: 0, aimId: -1, aox: 0, aoy: 0, ax: 0, ay: 0, fire: false,
    btn: { skill: false, swap: false, use: false },
  };
  state: 'playing' | 'paused' | 'perk' | 'dead' | 'win' = 'playing';
  floor = 1;
  level!: Level; mapCv!: HTMLCanvasElement; mapCtx!: CanvasRenderingContext2D;
  player!: Player;
  enemies: Enemy[] = []; bullets: Bullet[] = []; parts: Particle[] = []; fxs: Fx[] = []; texts: FloatText[] = [];
  pickups: Pickup[] = []; drops: WeaponDrop[] = []; chests: Chest[] = []; props: Prop[] = []; turrets: Turret[] = [];
  propMap = new Map<number, Prop>();
  cam = { x: 0, y: 0 }; shakeT = 0; time = 0; hitstop = 0;
  stats = { kills: 0, coins: 0, time: 0, sparks: 0 };
  killsBy: Record<string, number> = {};
  boss: Enemy | null = null;
  portal: { x: number; y: number; t: number } | null = null;
  fade = 1; fadeDir = -1; pendingFloor = false;
  prompt: { text: string; x: number; y: number; color: string } | null = null;
  banner: { text: string; sub: string; t: number } | null = null;
  cheats: Cheats = adminCheats(); // читы личной админки, читаются в начале забега
  cut: CutScene | null = null; // кат-сцена смены фазы финального босса: мир замирает, камера наезжает, идёт диалог
  nextId = 1; deadT = 0; running = false; raf = 0; last = 0; acc = 0;
  curRoom: Room | null = null;
  swingDir = 1;
  streak = 0; streakT = 0; bestStreak = 0;
  shakePow = 0; killFlash = 0;
  comboBanner: { n: number; t: number } | null = null;
  vacuumT = 0;
  perkDelay = -1; winDelay = -1; deadSent = false;
  bestFloor = 0;
  cb: Callbacks;
  pendingPerk = false;
  bossBuff = false; // после босса сначала предлагаем бафф оружия
  offeredBuff = false; // текущий выбор — бафф, после него будет обычный выбор перков
  victory = false;
  private handlers: [EventTarget, string, EventListener, AddEventListenerOptions?][] = [];

  // компаньон похода (или null): его бонус применяется сразу при создании героя
  companion: string | null = null;
  trailColor: string | null = null;
  ghostT = 0; // таймер цветных силуэтов при ходьбе (косметика-след)
  fireRings: { x: number; y: number; t: number; cd: number }[] = []; // огненные кольца финального босса: жгут, если наступить
  tracerId: string | null = null;

  constructor(cv: HTMLCanvasElement, ui: HTMLCanvasElement, hero: HeroDef, cb: Callbacks, opts: { companion?: string | null; cosmetics?: { trail?: string | null; tracer?: string | null }; startFloor?: number } = {}) {
    this.cv = cv; this.ui = ui; this.cb = cb;
    this.ctx = cv.getContext('2d')!;
    this.uctx = ui.getContext('2d')!;
    initSprites();
    try { this.bestFloor = Number(localStorage.getItem('ember_best') || 0); } catch { this.bestFloor = 0; }
    this.player = this.createPlayer(hero);
    const comp = opts.companion ? COMPANION_BY_ID[opts.companion] : undefined;
    if (comp) { this.companion = comp.id; comp.apply(this.player); }
    // косметика: цвет следа героя и id трассера для своих пуль
    const tr = opts.cosmetics?.trail ? COSMETIC_BY_ID[opts.cosmetics.trail] : undefined;
    this.trailColor = tr && tr.kind === 'trail' ? tr.color : null;
    const tc = opts.cosmetics?.tracer ? COSMETIC_BY_ID[opts.cosmetics.tracer] : undefined;
    this.tracerId = tc && tc.kind === 'tracer' ? tc.id : null;
    this.touch.on = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.resize();
    // старт с выбранного в лобби этажа (не выше уже пройденных)
    this.loadFloor(Math.max(1, Math.min(WIN_FLOOR, Math.floor(opts.startFloor ?? 1))));
    this.attach();
  }

  // ------------------------------------------------------------ setup
  createPlayer(h: HeroDef): Player {
    return {
      hero: h, x: 0, y: 0, vx: 0, vy: 0, hp: h.hp, maxHp: h.hp, armor: h.armor, maxArmor: h.armor, energy: h.energy, maxEnergy: h.energy,
      weapons: [mkWeapon(h.weapons[0]), h.weapons[1] ? mkWeapon(h.weapons[1]) : null], cur: 0,
      aim: 0, face: 1, walkT: 0, moving: false, invuln: 0, armorT: 0, armorTick: 0, flash: 0,
      walkPhase: 0, walkBlend: 0, idleT: 0, turnT: 0, stepParity: 0,
      bobY: 0, scaleX: 1, scaleY: 1, animFrame: 0, squashT: 0, hurtT: 0, trail: [], deathT: 0,
      skillCd: 0, rageT: 0, rateT: 0, dual: 0, buff: 0, dash: null, charge: 0, spin: 0, swing: null, kick: 0, coins: 0, queue: [],
      mods: { dmg: 1, rate: 1, crit: 0, speed: 1, pierce: 0, vamp: 0, magnet: 1, armorRegen: 1, bounce: 0, slow: 0, burn: 0, homing: 0, blast: 0, wdmg: 1 }, clickT: 0,
    };
  }

  resize() {
    const w = window.innerWidth; const h = window.innerHeight;
    this.S = Math.max(2, Math.round(Math.min(h / 270, w / 380)));
    this.W = Math.ceil(w / this.S); this.H = Math.ceil(h / this.S);
    this.cv.width = this.W; this.cv.height = this.H;
    this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
    this.ui.width = w; this.ui.height = h;
    this.ui.style.width = w + 'px'; this.ui.style.height = h + 'px';
    this.ctx.imageSmoothingEnabled = false;
  }

  loadFloor(floor: number) {
    this.floor = floor;
    const lv = generateLevel(floor);
    this.level = lv;
    this.mapCv = renderMap(lv, THEMES[lv.theme]);
    this.mapCtx = this.mapCv.getContext('2d')!;
    this.enemies = []; this.bullets = []; this.parts = []; this.fxs = []; this.texts = []; this.pickups = []; this.fireRings = [];
    this.drops = []; this.chests = []; this.props = []; this.turrets = []; this.propMap.clear();
    this.boss = null; this.portal = null; this.curRoom = null;
    for (const ps of lv.props) {
      const hp = ps.kind === 'crate' || ps.kind === 'gifts' ? 3 : ps.kind === 'barrel' ? 2 : 99999;
      const p: Prop = { x: ps.tx * T + 8, y: ps.ty * T + 8, tx: ps.tx, ty: ps.ty, kind: ps.kind, hp, flash: 0 };
      this.props.push(p);
      this.propMap.set(ps.ty * lv.mw + ps.tx, p);
    }
    const start = lv.rooms[0];
    this.player.x = (start.x + start.w / 2) * T;
    this.player.y = (start.y + start.h / 2) * T;
    this.player.vx = this.player.vy = 0;
    start.visited = true;
    for (const r of lv.rooms) {
      if (r.type === 'treasure') this.chests.push({ x: (r.x + r.w / 2) * T, y: (r.y + r.h / 2) * T, tier: 2, open: false, t: 0 });
    }
    this.cam.x = this.player.x; this.cam.y = this.player.y;
    this.streak = 0; this.streakT = 0; this.comboBanner = null;
    this.vacuumT = 0; this.perkDelay = -1; this.winDelay = -1; this.killFlash = 0; this.shakePow = 0;
    this.fade = 1; this.fadeDir = -1; this.pendingFloor = false;
    this.banner = { text: tr('ЭТАЖ {v0}', { v0: floor }), sub: tr(THEMES[lv.theme].name), t: 3 };
    if (floor === 1) {
      // starter chest near spawn so weapons are discoverable
    }
  }

  // ------------------------------------------------------------ input
  private on(t: EventTarget, e: string, f: (ev: any) => void, o?: AddEventListenerOptions) {
    t.addEventListener(e, f, o);
    this.handlers.push([t, e, f, o]);
  }

  attach() {
    this.on(window, 'keydown', (e: KeyboardEvent) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (e.code) this.keys.add(e.code);
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) e.preventDefault();
      if (k === 'escape' || k === 'p') this.togglePause();
      if (this.state !== 'playing') return;
      if (this.cut) { if (['e', 'enter', 'f', ' '].includes(k)) this.cutAdvance(); return; }
      if (k === 'q' || k === 'tab' || k === 'x') this.swap();
      if (k === 'e' || k === 'f') this.interact();
      if (k === ' ' || k === 'shift') this.useSkill();
    });
    this.on(window, 'keyup', (e: KeyboardEvent) => { this.keys.delete(e.key.toLowerCase()); if (e.code) this.keys.delete(e.code); });
    this.on(window, 'blur', () => { this.keys.clear(); this.mouse.down = false; if (this.state === 'playing') this.togglePause(); });
    this.on(this.ui, 'mousemove', (e: MouseEvent) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; });
    this.on(this.ui, 'mousedown', (e: MouseEvent) => {
      initAudio();
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      if (e.button === 0) { this.mouse.down = true; if (this.cut) this.cutAdvance(); }
      if (e.button === 2 && this.state === 'playing' && !this.cut) this.swap();
    });
    this.on(window, 'mouseup', (e: MouseEvent) => { if (e.button === 0) this.mouse.down = false; });
    this.on(this.ui, 'contextmenu', (e: Event) => e.preventDefault());
    this.on(this.ui, 'wheel', (e: WheelEvent) => { if (this.state === 'playing' && !this.cut && Math.abs(e.deltaY) > 0) this.swap(); }, { passive: true });
    this.on(window, 'resize', () => this.resize());
    // touch
    const handleTouch = (e: TouchEvent, type: 'start' | 'move' | 'end') => {
      e.preventDefault();
      initAudio();
      const w = window.innerWidth; const h = window.innerHeight;
      const tt = this.touch;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (type === 'start' && this.cut) { this.cutAdvance(); continue; }
        if (type === 'start') {
          const btn = this.touchButtons(w, h);
          let used = false;
          for (const b of btn) {
            if (Math.hypot(t.clientX - b.x, t.clientY - b.y) < b.r + 8) {
              (tt.btn as any)[b.id] = true; used = true;
            }
          }
          if (used) continue;
          if (t.clientX < w / 2 && tt.moveId < 0) { tt.moveId = t.identifier; tt.mox = tt.mx = t.clientX; tt.moy = tt.my = t.clientY; }
          else if (t.clientX >= w / 2 && tt.aimId < 0) { tt.aimId = t.identifier; tt.aox = tt.ax = t.clientX; tt.aoy = tt.ay = t.clientY; tt.fire = true; }
        } else if (type === 'move') {
          if (t.identifier === tt.moveId) { tt.mx = t.clientX; tt.my = t.clientY; }
          if (t.identifier === tt.aimId) { tt.ax = t.clientX; tt.ay = t.clientY; }
        } else {
          if (t.identifier === tt.moveId) tt.moveId = -1;
          if (t.identifier === tt.aimId) { tt.aimId = -1; tt.fire = false; }
        }
      }
      if (type === 'start') {
        if (tt.btn.skill) { this.useSkill(); tt.btn.skill = false; }
        if (tt.btn.swap) { this.swap(); tt.btn.swap = false; }
        if (tt.btn.use) { this.interact(); tt.btn.use = false; }
      }
    };
    this.on(this.ui, 'touchstart', (e: TouchEvent) => handleTouch(e, 'start'), { passive: false });
    this.on(this.ui, 'touchmove', (e: TouchEvent) => handleTouch(e, 'move'), { passive: false });
    this.on(this.ui, 'touchend', (e: TouchEvent) => handleTouch(e, 'end'), { passive: false });
    this.on(this.ui, 'touchcancel', (e: TouchEvent) => handleTouch(e, 'end'), { passive: false });
  }

  touchButtons(w: number, h: number) {
    return [
      { id: 'skill', x: w - 56, y: h - 190, r: 32 },
      { id: 'swap', x: w - 130, y: h - 230, r: 26 },
      { id: 'use', x: w - 56, y: h - 270, r: 26 },
    ];
  }

  detach() {
    for (const [t, e, f, o] of this.handlers) t.removeEventListener(e, f, o);
    this.handlers = [];
  }

  start() {
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      let dt = (now - this.last) / 1000;
      this.last = now;
      if (dt > 0.1) dt = 0.1;
      this.acc += dt;
      let n = 0;
      while (this.acc >= 1 / 60 && n < 5) { this.update(1 / 60); this.acc -= 1 / 60; n++; }
      if (n === 5) this.acc = 0;
      drawGame(this);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.detach();
    setMusic('off');
  }

  togglePause() {
    if (this.state === 'playing') { this.state = 'paused'; this.cb.onPause(true); }
    else if (this.state === 'paused') { this.state = 'playing'; this.cb.onPause(false); }
  }
  resume() { if (this.state === 'paused') { this.state = 'playing'; this.cb.onPause(false); } }

  // ------------------------------------------------------------ helpers
  worldMouse() {
    return { x: this.cam.x - this.W / 2 + this.mouse.x / this.S, y: this.cam.y - this.H / 2 + this.mouse.y / this.S };
  }
  blockedAt(px: number, py: number) {
    const tx = Math.floor(px / T); const ty = Math.floor(py / T);
    const lv = this.level;
    if (tx < 0 || ty < 0 || tx >= lv.mw || ty >= lv.mh) return true;
    return lv.blk[ty * lv.mw + tx] === 1;
  }
  boxBlocked(x: number, y: number, hw: number) {
    return this.blockedAt(x - hw, y - hw) || this.blockedAt(x + hw, y - hw) || this.blockedAt(x - hw, y + hw) || this.blockedAt(x + hw, y + hw);
  }
  // длинный шаг (рывок, отталкивание, низкий FPS) дробим: иначе за один кадр враг перескакивает тонкую стену
  moveBox(o: { x: number; y: number }, dx: number, dy: number, hw: number) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 6));
    let hx = false; let hy = false;
    for (let i = 0; i < n; i++) {
      const r = this.moveBoxStep(o, dx / n, dy / n, hw);
      hx = hx || r.hx; hy = hy || r.hy;
    }
    return { hx, hy };
  }
  moveBoxStep(o: { x: number; y: number }, dx: number, dy: number, hw: number) {
    let hx = false; let hy = false;
    if (dx) {
      const ox = o.x; const nx = o.x + dx;
      if (!this.boxBlocked(nx, o.y, hw)) o.x = nx;
      else {
        hx = true;
        // snap flush to the wall; if the snap is not free (e.g. a corner is clipped while sliding along a wall), stay where we were
        const snap = dx > 0 ? Math.floor((nx + hw) / T) * T - hw - 0.01 : (Math.floor((nx - hw) / T) + 1) * T + hw + 0.01;
        if (!this.boxBlocked(snap, o.y, hw)) o.x = snap;
        else if (!this.boxBlocked(ox, o.y, hw)) o.x = ox;
        else o.x -= dx;
      }
    }
    if (dy) {
      const oy = o.y; const ny = o.y + dy;
      if (!this.boxBlocked(o.x, ny, hw)) o.y = ny;
      else {
        hy = true;
        const snap = dy > 0 ? Math.floor((ny + hw) / T) * T - hw - 0.01 : (Math.floor((ny - hw) / T) + 1) * T + hw + 0.01;
        if (!this.boxBlocked(o.x, snap, hw)) o.y = snap;
        else if (!this.boxBlocked(o.x, oy, hw)) o.y = oy;
        else o.y -= dy;
      }
    }
    return { hx, hy };
  }
  // solid ground only (void, walls, closed doors) — props and chests do not block sight
  solidAt(x: number, y: number) {
    const lv = this.level;
    const tx = Math.floor(x / T); const ty = Math.floor(y / T);
    if (tx < 0 || ty < 0 || tx >= lv.mw || ty >= lv.mh) return true;
    const i = ty * lv.mw + tx;
    const t = lv.tiles[i];
    // 1 = floor, 3 = floor under a prop (crates, barrels, pillars) — props block movement but never sight
    if (t === 3) return false;
    if (t !== 1) return true;
    return lv.blk[i] === 1;
  }
  // line of sight for AI and aiming: blocked by walls, closed doors AND props (crates, barrels, pillars)
  los(x0: number, y0: number, x1: number, y1: number) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.ceil(d / 6);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (this.blockedAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
    }
    return true;
  }
  // nearest free floor point to (x, y): used for loot that must never end up inside a wall
  // враг застрял в кармане: ищем путь по свободным клеткам комнаты до игрока и переносим его на несколько клеток вперёд по этому пути
  unjam(e: Enemy, hw: number) {
    const lv = this.level; const p = this.player; const W = lv.mw;
    const room = lv.rooms[e.room];
    const start = Math.floor(e.y / T) * W + Math.floor(e.x / T);
    const goal = Math.floor(p.y / T) * W + Math.floor(p.x / T);
    const prev = new Map<number, number>([[start, -1]]);
    const q = [start];
    let found = -1;
    for (let h = 0; h < q.length && h < 6000; h++) {
      const cur = q[h];
      if (cur === goal) { found = cur; break; }
      const cx = cur % W; const cy = Math.floor(cur / W);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = cx + dx; const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= lv.mh) continue;
        const ni = ny * W + nx;
        if (prev.has(ni)) continue;
        const x = nx * T + T / 2; const y = ny * T + T / 2;
        if (ni !== goal && (this.boxBlocked(x, y, hw) || this.roomAt(x, y) !== room)) continue;
        prev.set(ni, cur); q.push(ni);
      }
    }
    if (found < 0) return;
    const path: number[] = [];
    for (let c = found; c !== -1; c = prev.get(c)!) path.unshift(c);
    const step = path[Math.min(3, path.length - 1)];
    const x = (step % W) * T + T / 2; const y = Math.floor(step / W) * T + T / 2;
    if (this.boxBlocked(x, y, hw)) return;
    e.x = x; e.y = y; e.stuckT = 0; e.steerT = 0;
    this.pfx(e.x, e.y, 4, ENEMY_COLORS[e.def.id] || '#fff', 40, 0.3, 1, 0);
  }

  freeNear(x: number, y: number, hw = 0): { x: number; y: number } {
    const free = (px: number, py: number) => (hw > 0 ? !this.boxBlocked(px, py, hw) : !this.blockedAt(px, py));
    if (free(x, y)) return { x, y };
    for (let r = 3; r <= 64; r += 3) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const nx = x + Math.cos(a) * r; const ny = y + Math.sin(a) * r;
        if (free(nx, ny)) return { x: nx, y: ny };
      }
    }
    const r = this.nearRoom(x, y) || this.level.rooms[0];
    return { x: (r.x + r.w / 2) * T, y: (r.y + r.h / 2) * T };
  }
  roomAt(x: number, y: number, margin = 0): Room | null {
    for (const r of this.level.rooms) {
      if (x >= r.x * T + margin && x < (r.x + r.w) * T - margin && y >= r.y * T + margin && y < (r.y + r.h) * T - margin) return r;
    }
    return null;
  }
  // Like roomAt, but in a corridor returns the nearest room (used as "current room" so enemies there stay engaged).
  nearRoom(x: number, y: number): Room | null {
    const r = this.roomAt(x, y);
    if (r) return r;
    const lv = this.level;
    const tx = Math.floor(x / T); const ty = Math.floor(y / T);
    if (tx < 0 || ty < 0 || tx >= lv.mw || ty >= lv.mh) return this.curRoom;
    if (lv.tiles[ty * lv.mw + tx] !== 1 && lv.tiles[ty * lv.mw + tx] !== 3) return this.curRoom;
    let best: Room | null = null; let bd = 30 * T;
    for (const o of lv.rooms) {
      const dx = Math.max(o.x * T - x, 0, x - (o.x + o.w) * T);
      const dy = Math.max(o.y * T - y, 0, y - (o.y + o.h) * T);
      const d = Math.hypot(dx, dy);
      if (d < bd) { bd = d; best = o; }
    }
    return best || this.curRoom;
  }
  shake(n: number) {
    const k = getSettings().shake;
    if (k <= 0) { this.shakePow = 0; return; }
    this.shakePow = Math.min(12, Math.max(this.shakePow, n * k));
  }
  // An enemy only engages the player when the player is inside its room,
  // or close and in plain sight (so wandering guards can still be provoked).
  engages(e: Enemy): boolean {
    const p = this.player;
    const r = this.level.rooms[e.room];
    if (!r) return true;
    if (r.state === 'active') return true;
    if (this.curRoom === r) return true;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    return d < 72 && this.clearLine(e.x, e.y, p.x, p.y);
  }
  pfx(x: number, y: number, n: number, color: string, speed = 60, life = 0.4, size = 1, grav = 0, glow = false) {
    const dens = getSettings().particles;
    if (dens <= 0) return;
    n = Math.max(1, Math.round(n * dens));
    for (let i = 0; i < n; i++) {
      if (this.parts.length > 900) return;
      const a = Math.random() * Math.PI * 2;
      const s = Math.random() * speed;
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * rnd(0.6, 1), max: life, color, size, grav, fric: 3, glow });
    }
  }
  text(x: number, y: number, text: string, color = '#fff', size = 1, kind: 'info' | 'dmg' = 'info') {
    if (kind === 'dmg' && !getSettings().dmgNumbers) return;
    if (this.texts.length > 60) this.texts.shift();
    this.texts.push({ x: x + rnd(-4, 4), y, text, color, t: 0.8, vy: -28, size });
  }

  // ambient floating particles (dust / snow / embers) around the camera
  spawnAmbient(dt: number) {
    if (this.parts.length > 650) return;
    const theme = this.level.theme;
    const rate = theme === 1 ? 14 : 10; // per second
    if (Math.random() > rate * dt) return;
    const x = this.cam.x + rnd(-this.W / 2, this.W / 2);
    const y = this.cam.y + rnd(-this.H / 2, this.H / 2);
    if (theme === 1) {
      // snow
      this.parts.push({ x, y, vx: rnd(-8, 8), vy: rnd(10, 26), life: rnd(2, 4), max: 4, color: '#eaf6ff', size: 1, grav: 0, fric: 0 });
    } else if (theme === 2) {
      // embers rising
      this.parts.push({ x, y, vx: rnd(-6, 6), vy: rnd(-30, -12), life: rnd(1.5, 3), max: 3, color: Math.random() < 0.5 ? '#ff9a3c' : '#ffd23f', size: 1, grav: -6, fric: 0, glow: true });
    } else {
      // dust motes
      this.parts.push({ x, y, vx: rnd(-5, 5), vy: rnd(-4, 4), life: rnd(2, 5), max: 5, color: '#aab4d8', size: 1, grav: 0, fric: 0 });
    }
  }

  // ------------------------------------------------------------ main update
  update(dt: number) {
    if (this.fadeDir !== 0) {
      this.fade += this.fadeDir * dt * 2.2;
      if (this.fadeDir > 0 && this.fade >= 1) {
        this.fade = 1;
        if (this.pendingFloor) { this.loadFloor(this.floor + 1); }
      } else if (this.fadeDir < 0 && this.fade <= 0) { this.fade = 0; this.fadeDir = 0; }
    }
    if (this.state === 'dead') {
      this.deadT += dt; this.player.deathT += dt; this.updateFx(dt * 0.4); setMusic('off');
      if (!this.deadSent && this.deadT >= 1.8) { this.deadSent = true; this.cb.onDead(this.statsNow()); }
      return;
    }
    if (this.state !== 'playing') { setMusic('off'); return; }
    if (this.cut) { this.updateCut(dt); return; }
    if (this.hitstop > 0) { this.hitstop -= dt; return; }
    this.time += dt;
    this.stats.time += dt;
    // music mode: boss > combat > explore
    const bossAlive = !!this.boss && !this.boss.dead && this.boss.spawn <= 0;
    const combat = !this.boss && this.enemies.some((e) => !e.dead && e.spawn <= 0 && this.curRoom && e.room === this.curRoom.id);
    setMusic(bossAlive ? 'boss' : combat ? 'combat' : 'explore');
    musicTick();
    // kill streak timer
    if (this.streak > 0) {
      this.streakT -= dt;
      if (this.streakT <= 0) this.streak = 0;
    }
    if (this.comboBanner) { this.comboBanner.t -= dt; if (this.comboBanner.t <= 0) this.comboBanner = null; }
    this.killFlash = Math.max(0, this.killFlash - dt * 3);
    if (this.perkDelay > 0 && this.state === 'playing') {
      this.perkDelay -= dt;
      if (this.perkDelay <= 0) { this.perkDelay = -1; this.offerPerks(); }
    }
    if (this.winDelay > 0) {
      this.winDelay -= dt;
      if (this.winDelay <= 0) { this.winDelay = -1; this.state = 'win'; this.mouse.down = false; this.cb.onWin(this.statsNow()); }
    }
    this.spawnAmbient(dt);
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }
    this.updatePlayer(dt);
    this.updateRooms(dt);
    this.updateEnemies(dt);
    this.updateTurrets(dt);
    this.updateBullets(dt);
    this.updateFireRings(dt);
    // убитые враги доигрывают анимацию смерти (~0.34 с) и только потом уходят из списка
    for (const e of this.enemies) if (e.dead && e.dying > 0) e.dying = Math.max(0, e.dying - dt);
    if (this.enemies.some((e) => e.dead && e.dying <= 0)) this.enemies = this.enemies.filter((e) => !e.dead || e.dying > 0);
    this.updatePickups(dt);
    this.updateFx(dt);
    this.updateDoors(dt);
    this.updatePrompt();
    // camera
    const p = this.player;
    const wm = this.worldMouse();
    const lookX = (wm.x - p.x) * 0.12; const lookY = (wm.y - p.y) * 0.12;
    const k = 1 - Math.pow(0.001, dt);
    this.cam.x += (p.x + lookX - this.cam.x) * k;
    this.cam.y += (p.y + lookY - this.cam.y) * k;
    if (this.shakePow > 0.05) this.shakePow *= Math.exp(-9 * dt); else this.shakePow = 0;
  }

  axis() {
    let x = 0; let y = 0;
    const k = this.keys;
    if (k.has('a') || k.has('arrowleft') || k.has('KeyA')) x -= 1;
    if (k.has('d') || k.has('arrowright') || k.has('KeyD')) x += 1;
    if (k.has('w') || k.has('arrowup') || k.has('KeyW')) y -= 1;
    if (k.has('s') || k.has('arrowdown') || k.has('KeyS')) y += 1;
    const t = this.touch;
    if (t.moveId >= 0) {
      const dx = t.mx - t.mox; const dy = t.my - t.moy;
      const d = Math.hypot(dx, dy);
      if (d > 8) { x += dx / Math.max(d, 50) * Math.min(1, d / 50) ; y += dy / Math.max(d, 50) * Math.min(1, d / 50); }
    }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }

  curWeapon(): WeaponInst { return this.player.weapons[this.player.cur]!; }

  swap() {
    const p = this.player;
    if (!p.weapons[1]) return;
    p.cur = 1 - p.cur; p.charge = 0; p.spin = 0;
    sfx('swap');
  }

  // ------------------------------------------------------------ анимация ходьбы
  // Общая для героя: фаза шага идёт от пройденного расстояния, поэтому скорость
  // ног всегда совпадает со скоростью движения. На остановке походка не обрывается
  // резко, а плавно затухает за ~0.15 с.
  static readonly STRIDE = 7.5; // пикселей мира на один шаг

  animateWalk(p: Player, dist: number, dt: number) {
    const moving = dist > 0.02;
    const target = moving ? 1 : 0;
    const k = 1 - Math.exp(-13 * dt);
    p.walkBlend += (target - p.walkBlend) * k;
    if (p.walkBlend < 0.004) p.walkBlend = 0;
    if (moving) {
      const prev = Math.floor(p.walkPhase);
      p.walkPhase += dist / Game.STRIDE;
      p.idleT = 0;
      const beat = Math.floor(p.walkPhase);
      if (beat !== prev) {
        p.stepParity ^= 1;
        this.footstep(p);
      }
    } else {
      p.idleT += dt;
      // остановились — доводим фазу до целого шага, чтобы поза не застывала на полшаге
      if (p.walkBlend < 0.05) p.walkPhase = 0;
    }
  }

  // пыль из-под ног на каждом шаге, поочерёдно левой и правой
  footstep(p: Player) {
    if (this.parts.length > 700) return;
    const st = getSettings();
    if (st.particles <= 0) return;
    const side = p.stepParity ? 1 : -1;
    const bx = p.x + side * 3 * (p.face < 0 ? -1 : 1);
    for (let i = 0; i < Math.max(1, Math.round(2 * st.particles)); i++) {
      this.parts.push({
        x: bx + rnd(-1, 1), y: p.y + 7 + rnd(-1, 1),
        vx: -side * 14 * (p.face < 0 ? -1 : 1) + rnd(-6, 6), vy: rnd(-12, -3),
        life: rnd(0.22, 0.34), max: 0.34, color: this.trailColor ?? '#b9b2a0', size: 1, grav: -18, fric: 4,
      });
    }
  }

  // кадр спрайта, покачивание и масштаб — считается здесь, чтобы рендер был простым,
  // а анимацию можно было проверить тестами без браузера
  animateBody(p: Player, dt: number) {
    if (p.turnT > 0) p.turnT = Math.max(0, p.turnT - dt);
    if (p.squashT > 0) p.squashT = Math.max(0, p.squashT - dt);
    if (p.hurtT > 0) p.hurtT = Math.max(0, p.hurtT - dt);
    for (const t of p.trail) t.t -= dt;
    if (p.trail.length) p.trail = p.trail.filter((t) => t.t > 0);
    // косметика-след: при ходьбе оставляем цветные силуэты, как у рывка
    if (this.trailColor && p.moving && !p.dash) {
      this.ghostT -= dt;
      if (this.ghostT <= 0) { this.ghostT = 0.07; p.trail.push({ x: p.x, y: p.y, t: 0.3 }); if (p.trail.length > 10) p.trail.shift(); }
    }

    const b = p.walkBlend;
    const phase = p.walkPhase * Math.PI; // один шаг = половина цикла
    // покачивание корпуса: два подъёма на полный цикл, гаснет вместе с походкой
    let bob = -Math.abs(Math.sin(phase)) * b * 1.6; // сильнее подпрыгивает на шаге
    // дыхание в покое: медленный вдох раз в ~2.4 с
    if (b < 0.08) bob += Math.max(0, Math.sin(p.idleT * 2.6)) * (p.idleT > 0.6 ? 1 : 0) * (1 - b * 12 > 0 ? 1 - b * 12 : 0);
    p.bobY = bob;

    // приседание и поворот: короткий squash-stretch, чтобы тело не было «деревянным»
    let sx = 1; let sy = 1;
    if (p.turnT > 0) { const t = p.turnT / 0.14; sx -= 0.16 * t; sy += 0.1 * t; }
    if (p.squashT > 0) { const t = p.squashT / 0.22; sx += 0.18 * t; sy -= 0.22 * t; }
    if (p.hurtT > 0) { const t = p.hurtT / 0.18; sx += 0.22 * t; sy -= 0.16 * t; }
    // лёгкое приседание на каждом шаге
    sy -= 0.08 * b * Math.abs(Math.sin(phase));
    // покачивание из стороны в сторону: корпус чуть раздаётся на каждом шаге
    sx += 0.035 * b * Math.cos(phase);
    p.scaleX = sx; p.scaleY = sy;

    // beat походки 0..3 (0 — покой, 1 — шаг левой, 3 — пронос, 2 — шаг правой);
    // итоговый кадр спрайта выбирается в рендере, т.к. у разных героев разное число кадров
    const beat = Math.floor(p.walkPhase * 2) % 4;
    p.animFrame = b > 0.18 ? beat : -1;
  }

  // ходьба врага: та же логика, что у героя — фаза от пройденного пути и плавное затухание.
  // У летунов и слизней своя анимация, им шаг не нужен.
  animateEnemyWalk(e: Enemy, dist: number, dt: number) {
    const moving = dist > 0.02 && !e.def.fly;
    const k = 1 - Math.exp(-11 * dt);
    e.walkBlend += ((moving ? 1 : 0) - e.walkBlend) * k;
    if (e.walkBlend < 0.004) e.walkBlend = 0;
    if (moving) {
      // крупные враги шагают реже, мелкие — чаще
      const stride = Game.STRIDE * Math.max(0.8, Math.min(2.2, (e.def.r || 6) / 6));
      e.walkPhase += dist / stride;
      e.bobY = -Math.abs(Math.sin(e.walkPhase * Math.PI)) * e.walkBlend;
    } else if (e.walkBlend < 0.05) {
      e.walkPhase = 0; e.bobY = 0;
    } else {
      e.bobY = -Math.abs(Math.sin(e.walkPhase * Math.PI)) * e.walkBlend;
    }
    if (e.spawn <= 0 && e.bornT < 1) e.bornT = Math.min(1, e.bornT + dt * 4);
  }

  updatePlayer(dt: number) {
    const p = this.player;
    // safety net: never stay inside a blocked tile (closed door, prop, wall) — it would eat every shot at the muzzle
    if (this.boxBlocked(p.x, p.y, 3)) { const f = this.freeNear(p.x, p.y, 3); p.x = f.x; p.y = f.y; }
    const ax = this.axis();
    const sp = p.hero.speed * p.mods.speed * (p.hero.id === 'hunter' && p.buff > 0 ? 1.2 : 1);
    p.invuln = Math.max(0, p.invuln - dt);
    p.flash = Math.max(0, p.flash - dt);
    p.kick = Math.max(0, p.kick - dt * 30);
    p.skillCd = Math.max(0, p.skillCd - dt);
    // читы личной админки (см. admin.ts)
    if (this.cheats.god) { p.hp = p.maxHp; p.invuln = Math.max(p.invuln, 0.2); }
    if (this.cheats.energy) p.energy = p.maxEnergy;
    if (this.cheats.noCooldown) p.skillCd = 0;
    p.dual = Math.max(0, p.dual - dt);
    p.buff = Math.max(0, p.buff - dt);
    if (p.rageT > 0) { p.rageT -= dt; if (p.rageT <= 0) { p.rageT = 0; p.mods.dmg /= 1.6; } }
    if (p.rateT > 0) { p.rateT -= dt; if (p.rateT <= 0) { p.rateT = 0; p.mods.rate /= 1.8; } }
    p.clickT = Math.max(0, p.clickT - dt);

    if (p.dash) {
      p.dash.t -= dt;
      const ds = 330;
      this.moveBox(p, p.dash.dx * ds * dt, 0, 4);
      this.moveBox(p, 0, p.dash.dy * ds * dt, 4);
      // след рывка: силуэты героя остаются позади и тают
      p.trail.push({ x: p.x, y: p.y, t: 0.26 });
      if (p.trail.length > 10) p.trail.shift();
      if (Math.random() < 0.8) this.parts.push({ x: p.x, y: p.y + 2, vx: 0, vy: 0, life: 0.25, max: 0.25, color: this.trailColor ?? '#7be6a0', size: 3, grav: 0, fric: 1 });
      if (p.dash.t <= 0) p.dash = null;
    } else {
      const ox = p.x; const oy = p.y;
      p.moving = ax.x !== 0 || ax.y !== 0;
      this.moveBox(p, (ax.x * sp + p.vx) * dt, 0, 4);
      this.moveBox(p, 0, (ax.y * sp + p.vy) * dt, 4);
      p.vx *= Math.exp(-10 * dt); p.vy *= Math.exp(-10 * dt);
      // фаза шага считается от реально пройденного пути: упёрлись в стену — ноги стоят,
      // замедлились — шаг реже. Поэтому ноги больше не «едут» по полу.
      const dist = Math.hypot(p.x - ox, p.y - oy);
      this.animateWalk(p, dist, dt);
    }
    if (p.dash) { p.walkBlend += (1 - p.walkBlend) * (1 - Math.exp(-14 * dt)); p.idleT = 0; }

    // aim
    const t = this.touch;
    if (t.aimId >= 0) {
      const dx = t.ax - t.aox; const dy = t.ay - t.aoy;
      if (Math.hypot(dx, dy) > 6) p.aim = Math.atan2(dy, dx);
    } else if (!t.on || this.mouse.x || this.mouse.y) {
      const wm = this.worldMouse();
      p.aim = Math.atan2(wm.y - (p.y - 2), wm.x - p.x);
    }
    const nf: 1 | -1 = Math.cos(p.aim) >= 0 ? 1 : -1;
    if (nf !== p.face) { p.face = nf; p.turnT = 0.14; } // разворот — короткий squash вместо мгновенного отзеркаливания
    this.animateBody(p, dt);

    // armor regen
    if (p.armorT > 0) p.armorT -= dt;
    else if (p.armor < p.maxArmor) {
      p.armorTick -= dt * p.mods.armorRegen;
      if (p.armorTick <= 0) { p.armor++; p.armorTick = 1.2; sfx('armor', 0.4); this.pfx(p.x, p.y, 5, '#9fd8ff', 30, 0.4); }
    }

    // swing anim
    if (p.swing) { p.swing.t += dt; if (p.swing.t >= p.swing.max) p.swing = null; }

    // queued burst shots
    for (const q of p.queue) q.t -= dt;
    while (p.queue.length && p.queue[0].t <= 0) { const q = p.queue.shift()!; this.fireWeapon(q.w, q.frac, true); }

    // firing
    const firing = this.mouse.down || this.touch.fire;
    const w = this.curWeapon();
    for (const wi of p.weapons) if (wi) wi.cd = Math.max(0, wi.cd - dt);
    const d = w.def;
    if (d.spin > 0) {
      if (firing && (d.cost <= p.energy)) p.spin = Math.min(1, p.spin + dt / d.spin);
      else p.spin = Math.max(0, p.spin - dt * 1.6);
    }
    if (d.charge > 0) {
      if (firing && p.energy >= d.cost && w.cd <= 0) {
        const before = p.charge;
        p.charge = Math.min(d.charge, p.charge + dt);
        if (before < d.charge && p.charge >= d.charge) { sfx('click', 0.8); this.pfx(p.x + Math.cos(p.aim) * 12, p.y + Math.sin(p.aim) * 12, 6, '#ffffff', 40, 0.3); }
      } else if (!firing && p.charge > 0) {
        if (p.charge >= d.charge * 0.25 && p.energy >= d.cost) this.tryFire(w, p.charge / d.charge);
        p.charge = 0;
      } else if (firing && p.energy < d.cost) { p.charge = 0; if (p.clickT <= 0) { sfx('click'); p.clickT = 0.3; } }
    } else if (firing) {
      this.tryFire(w, 1);
    }
    if (p.dual > 0 && firing) {
      const o = p.weapons[1 - p.cur];
      if (o && o.def.charge === 0) this.tryFire(o, 1, true);
    }
    if (this.keys.has('m') ) { /* mute handled in UI */ }
  }

  tryFire(w: WeaponInst, frac: number, silentFail = false) {
    const p = this.player; const d = w.def;
    if (w.cd > 0) return;
    if (d.cost > p.energy) {
      if (!silentFail && p.clickT <= 0) { sfx('click'); p.clickT = 0.35; this.text(p.x, p.y - 16, tr('НЕТ ЭНЕРГИИ'), '#6ab0ff'); }
      return;
    }
    p.energy -= d.cost;
    const spinMul = d.spin > 0 ? 0.3 + 0.7 * p.spin : 1;
    w.cd = 1 / (d.rate * p.mods.rate * spinMul);
    this.fireWeapon(w, frac, false);
  }

  muzzlePos(d: WeaponDef, ang: number) {
    const p = this.player;
    const mx = p.x + Math.cos(ang) * (d.muzzle + 5);
    const my = p.y - 2 + Math.sin(ang) * (d.muzzle + 5);
    // point-blank: if an enemy sits between the player and the muzzle, start the shot inside it —
    // otherwise an enemy hugging the player (e.g. a small slime on top of you) could never be hit by a gun
    const cos = Math.cos(ang); const sin = Math.sin(ang);
    const dist = Math.hypot(mx - p.x, my - (p.y - 2));
    for (const e of this.enemies) {
      if (e.dead || e.spawn > 0) continue;
      const dx = e.x - p.x; const dy = e.y - (p.y - 2);
      const along = dx * cos + dy * sin;
      if (along > dist + e.r || along < -e.r) continue;
      const perp = Math.abs(-dx * sin + dy * cos);
      if (perp < e.r + 3) return { x: p.x, y: p.y - 2 };
    }
    if (this.blockedAt(mx, my)) return { x: p.x, y: p.y - 2 };
    return { x: mx, y: my };
  }

  mkBullet(o: Partial<Bullet> & { x: number; y: number; vx: number; vy: number }): Bullet {
    const b: Bullet = {
      dmg: 1, r: 2, life: 1, maxLife: 1, friendly: true, style: 'bullet', pierce: 0, bounce: 0, blast: 0, burn: 0, slow: 0, homing: 0, knock: 20,
      crit: false, hits: [], fuse: false, pull: 0, tick: 0, ang: 0, accel: 0, friction: 0, boom: null, wave: false, spawn: 0, tracer: null, tr: [], ...o,
    };
    b.maxLife = b.life;
    if (b.friendly && this.tracerId) b.tracer = this.tracerId;
    b.ang = Math.atan2(b.vy, b.vx);
    this.bullets.push(b);
    return b;
  }

  fireWeapon(w: WeaponInst, frac: number, fromQueue: boolean) {
    const p = this.player; const d = w.def;
    const ang = p.aim;
    const cos = Math.cos(ang); const sin = Math.sin(ang);
    const critChance = 0.05 + p.mods.crit + d.crit + (p.buff > 0 ? 0.25 : 0);
    const dmgMul = p.mods.dmg * (p.buff > 0 ? 1.35 : 1);
    sfx(d.sfx);
    p.kick = d.recoil;
    if (d.shake) this.shake(d.shake);
    const m = this.muzzlePos(d, ang);

    switch (d.mode) {
      case 'bullet': {
        if (!fromQueue && d.burst > 1) {
          for (let i = 1; i < d.burst; i++) p.queue.push({ t: i * d.burstGap, w, frac });
        }
        const n = d.pellets;
        const spr = (d.spread * Math.PI) / 180;
        for (let i = 0; i < n; i++) {
          let a = ang;
          if (n > 1) a += ((i / (n - 1)) - 0.5) * spr * 0.6 + (Math.random() - 0.5) * spr * 0.4;
          else a += (Math.random() - 0.5) * spr;
          let speed = d.speed * (0.94 + Math.random() * 0.12);
          let dmg = d.dmg * dmgMul;
          let pierce = d.pierce + p.mods.pierce;
          dmg *= p.mods.wdmg;
          if (d.charge > 0) {
            dmg *= 0.35 + 0.65 * frac; speed *= 0.55 + 0.45 * frac;
            if (frac > 0.95) { pierce += 1; }
          }
          const crit = Math.random() < critChance;
          if (crit) dmg *= 2;
          const b = this.mkBullet({
            x: m.x, y: m.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg, r: d.r, life: d.life, style: d.style, pierce,
            bounce: d.bounce + p.mods.bounce, blast: d.blast + p.mods.blast, burn: d.burn + p.mods.burn, slow: Math.max(d.slow, p.mods.slow),
            homing: d.homing + p.mods.homing, knock: d.knock, crit, fuse: d.fuse, pull: d.pull,
          });
          if (d.style === 'rocket') b.accel = 1.2;
          if (d.style === 'grenade') b.friction = 1.5;
        }
        if (d.style === 'fire') this.pfx(m.x, m.y, 1, '#ffb040', 30, 0.2, 2, 0, true);
        else this.muzzleFlash(m.x, m.y, ang, d);
        break;
      }
      case 'boomerang': {
        const crit = Math.random() < critChance;
        const b = this.mkBullet({
          x: m.x, y: m.y, vx: cos * d.speed, vy: sin * d.speed, dmg: d.dmg * dmgMul * (crit ? 2 : 1), r: d.r, life: 3, style: 'boom', pierce: 99, knock: 60, crit,
        });
        b.boom = { phase: 0, ox: p.x, oy: p.y, dist: 125 };
        break;
      }
      case 'beam': {
        let dmg = d.dmg * dmgMul;
        let width = 3;
        if (d.charge > 0) { dmg *= 0.3 + 0.7 * frac; width = 3 + 5 * frac; }
        const crit = Math.random() < critChance;
        if (crit) dmg *= 2;
        this.beam(m.x, m.y, ang + (Math.random() - 0.5) * 0.02, d.reach, width, dmg, crit, d.style === 'rail');
        this.pfx(m.x, m.y, 6, d.style === 'rail' ? '#d9a0ff' : '#7ff6ff', 80, 0.25, 1, 0, true);
        break;
      }
      case 'chain': this.chainLightning(m.x, m.y, ang, d, dmgMul * (Math.random() < critChance ? 2 : 1)); break;
      case 'melee': {
        const dir = (this.swingDir *= -1);
        p.swing = { t: 0, max: 0.17, dir, arc: d.arc, ang, w: d };
        const crit = Math.random() < critChance;
        this.fxs.push({ type: 'slash', x: p.x, y: p.y - 2, ang, arc: d.arc, reach: d.reach, dir, t: 0, max: 0.17, color: d.burn ? '#ffb040' : crit ? '#ffe36b' : '#ffffff' });
        this.meleeHit(ang, d, d.dmg * dmgMul * (crit ? 2 : 1), crit);
        p.vx += cos * 70; p.vy += sin * 70;
        if (d.wave) {
          this.mkBullet({ x: p.x + cos * 14, y: p.y - 2 + sin * 14, vx: cos * 190, vy: sin * 190, dmg: d.dmg * dmgMul * 0.6, r: 7, life: 0.5, style: 'wave', pierce: 99, burn: d.burn, knock: 40 });
        }
        break;
      }
      case 'thrust': {
        const crit = Math.random() < critChance;
        const dmg = d.dmg * dmgMul * (crit ? 2 : 1);
        p.swing = { t: 0, max: 0.14, dir: 0, arc: 0, ang, w: d };
        this.fxs.push({ type: 'thrust', x: p.x, y: p.y - 2, ang, len: d.reach, t: 0, max: 0.16 });
        for (const e of this.enemies) {
          if (e.dead || e.spawn > 0) continue;
          const dx = e.x - p.x; const dy = e.y - (p.y - 2);
          const along = dx * cos + dy * sin; const perp = Math.abs(-dx * sin + dy * cos);
          if (along > -4 && along < d.reach + e.r && perp < e.r + 5) this.damageEnemy(e, dmg, { crit, kx: cos, ky: sin, knock: d.knock });
        }
        this.hitProps(p.x, p.y - 2, d.reach, ang, 0.4, dmg);
        this.deflect(p.x, p.y - 2, d.reach, ang, 0.4);
        p.vx += cos * 80; p.vy += sin * 80;
        break;
      }
      case 'slam': {
        const cx = p.x + cos * d.reach * 0.6; const cy = p.y - 2 + sin * d.reach * 0.6;
        const crit = Math.random() < critChance;
        const dmg = d.dmg * dmgMul * (crit ? 2 : 1);
        p.swing = { t: 0, max: 0.25, dir: 1, arc: 150, ang, w: d };
        this.fxs.push({ type: 'ring', x: cx, y: cy, r0: 6, r1: d.reach, t: 0, max: 0.3, color: '#ffe9a0' });
        this.fxs.push({ type: 'ring', x: cx, y: cy, r0: 2, r1: d.reach * 0.7, t: 0, max: 0.22, color: '#ffffff' });
        this.pfx(cx, cy, 22, '#cfc7b0', 110, 0.5, 2, 0);
        for (const e of this.enemies) {
          if (e.dead || e.spawn > 0) continue;
          const dist = Math.hypot(e.x - cx, e.y - cy);
          if (dist < d.reach + e.r) {
            const k = Math.max(dist, 1);
            this.damageEnemy(e, dmg, { crit, kx: (e.x - cx) / k, ky: (e.y - cy) / k, knock: d.knock });
            if (!e.def.boss) e.warn = 0;
          }
        }
        this.hitProps(cx, cy, d.reach, 0, Math.PI, dmg);
        this.bullets = this.bullets.filter((b) => b.friendly || Math.hypot(b.x - cx, b.y - cy) > d.reach);
        break;
      }
    }
  }

  muzzleFlash(x: number, y: number, ang: number, d: WeaponDef) {
    if (d.kind === 'bow') return;
    const col = d.style === 'ice' ? '#aeeeff' : d.style === 'orb' || d.style === 'void' ? '#d9a0ff' : d.style === 'fireball' ? '#ffb040' : '#ffe9a0';
    for (let i = 0; i < 3; i++) {
      const a = ang + (Math.random() - 0.5) * 0.6;
      const s = 40 + Math.random() * 60;
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.12, max: 0.12, color: col, size: 2, grav: 0, fric: 6, glow: true });
    }
    if (d.kind === 'gun' && d.cost >= 0 && d.rate < 10 && d.style !== 'fire') {
      // shell casing
      const side = ang + Math.PI / 2 * (Math.cos(ang) >= 0 ? -1 : 1);
      this.parts.push({ x: this.player.x, y: this.player.y - 3, vx: Math.cos(side) * 40 + (Math.random() - 0.5) * 20, vy: Math.sin(side) * 40 - 30, life: 0.5, max: 0.5, color: '#e5b94a', size: 1, grav: 200, fric: 2 });
    }
  }

  // melee: damage in arc, deflect bullets, break props
  meleeHit(ang: number, d: WeaponDef, dmg: number, crit: boolean) {
    const p = this.player;
    const cx = p.x; const cy = p.y - 2;
    const half = (d.arc * Math.PI) / 360;
    let hit = false;
    for (const e of this.enemies) {
      if (e.dead || e.spawn > 0) continue;
      const dx = e.x - cx; const dy = e.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > d.reach + e.r + 2) continue;
      let da = Math.atan2(dy, dx) - ang;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      const slack = Math.atan2(e.r, Math.max(dist, 4));
      if (Math.abs(da) <= half + slack) {
        this.damageEnemy(e, dmg, { crit, kx: dx / Math.max(dist, 1), ky: dy / Math.max(dist, 1), knock: d.knock, burn: d.burn });
        hit = true;
      }
    }
    this.hitProps(cx, cy, d.reach, ang, half, dmg);
    this.deflect(cx, cy, d.reach + 4, ang, half);
    if (hit) { this.hitstop = Math.max(this.hitstop, 0.035); this.shake(1.5); }
  }

  deflect(cx: number, cy: number, reach: number, ang: number, half: number) {
    for (const b of this.bullets) {
      if (b.friendly) continue;
      const dx = b.x - cx; const dy = b.y - cy;
      if (Math.hypot(dx, dy) > reach + 4) continue;
      let da = Math.atan2(dy, dx) - ang;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) <= half + 0.2) {
        b.friendly = true; b.dmg = 4 * this.player.mods.dmg; b.pierce = 0;
        const s = Math.max(120, Math.hypot(b.vx, b.vy)) * 1.2;
        b.vx = Math.cos(ang + da * 0.2) * s; b.vy = Math.sin(ang + da * 0.2) * s; b.life = 1; b.style = 'reflect'; b.hits = [];
        this.pfx(b.x, b.y, 4, '#ffffff', 50, 0.2, 1, 0, true);
        sfx('crit', 0.5);
      }
    }
  }

  hitProps(cx: number, cy: number, reach: number, ang: number, half: number, dmg: number) {
    for (const pr of [...this.props]) {
      if (pr.kind === 'pillar') continue;
      const dx = pr.x - cx; const dy = pr.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > reach + 8) continue;
      let da = Math.atan2(dy, dx) - ang;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) <= half + 0.5 || half >= Math.PI) this.damageProp(pr, Math.max(1, dmg / 8));
    }
  }

  beam(x: number, y: number, ang: number, len: number, w: number, dmg: number, crit: boolean, rail: boolean) {
    const cos = Math.cos(ang); const sin = Math.sin(ang);
    let L = len;
    for (let s = 0; s < len; s += 2) {
      const px = x + cos * s; const py = y + sin * s;
      if (this.blockedAt(px, py)) {
        const pr = this.propMap.get(Math.floor(py / T) * this.level.mw + Math.floor(px / T));
        if (pr) this.damageProp(pr, Math.max(1, dmg / 6));
        L = s; break;
      }
    }
    const ex = x + cos * L; const ey = y + sin * L;
    const hits: { e: Enemy; t: number }[] = [];
    for (const e of this.enemies) {
      if (e.dead || e.spawn > 0) continue;
      const dx = e.x - x; const dy = e.y - y;
      const along = dx * cos + dy * sin; const perp = Math.abs(-dx * sin + dy * cos);
      if (along > 0 && along < L + e.r && perp < e.r + w / 2 + 1 && this.clearLine(x, y, e.x, e.y)) hits.push({ e, t: along });
    }
    hits.sort((a, b) => a.t - b.t);
    for (const h of hits) this.damageEnemy(h.e, dmg, { crit, kx: cos, ky: sin, knock: rail ? 140 : 30 });
    this.fxs.push({ type: 'beam', x0: x, y0: y, x1: ex, y1: ey, w, t: 0, max: rail ? 0.3 : 0.12, color: rail ? '#b66cff' : '#4af0ff', core: '#ffffff' });
    this.pfx(ex, ey, rail ? 14 : 5, rail ? '#e0b0ff' : '#aaffff', 80, 0.3, 1, 0, true);
    // erase hostile bullets along the beam
    if (rail) this.bullets = this.bullets.filter((b) => {
      if (b.friendly) return true;
      const dx = b.x - x; const dy = b.y - y;
      const along = dx * cos + dy * sin; const perp = Math.abs(-dx * sin + dy * cos);
      return !(along > 0 && along < L && perp < w);
    });
  }

  chainLightning(x: number, y: number, ang: number, d: WeaponDef, mul: number) {
    const p = this.player;
    let cur = { x, y };
    const pts = [{ x, y }];
    const used = new Set<number>();
    let first: Enemy | null = null; let best = 1e9;
    for (const e of this.enemies) {
      if (e.dead || e.spawn > 0) continue;
      const dx = e.x - p.x; const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > d.reach) continue;
      let da = Math.atan2(dy, dx) - ang;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) > 0.55) continue;
      if (!this.los(p.x, p.y, e.x, e.y)) continue;
      const score = dist + Math.abs(da) * 80;
      if (score < best) { best = score; first = e; }
    }
    if (!first) {
      const ex = x + Math.cos(ang) * 70; const ey = y + Math.sin(ang) * 70;
      this.addBolt(pts, cur, { x: ex, y: ey });
      this.fxs.push({ type: 'chain', pts, t: 0, max: 0.15 });
      this.pfx(ex, ey, 4, '#fff27a', 60, 0.2, 1, 0, true);
      return;
    }
    let target: Enemy | null = first;
    let dmg = d.dmg * this.player.mods.dmg * mul;
    for (let i = 0; i <= d.chain && target; i++) {
      used.add(target.id);
      this.addBolt(pts, cur, { x: target.x, y: target.y - 2 });
      this.damageEnemy(target, dmg, { crit: mul > 1.5, kx: 0, ky: 0, knock: 0, slow: 0.8, noFlashText: false });
      this.pfx(target.x, target.y, 4, '#fff27a', 60, 0.25, 1, 0, true);
      cur = { x: target.x, y: target.y - 2 };
      dmg *= 0.85;
      let nxt: Enemy | null = null; let nd = 80;
      for (const e of this.enemies) {
        if (e.dead || e.spawn > 0 || used.has(e.id)) continue;
        const dist = Math.hypot(e.x - cur.x, e.y - cur.y);
        if (dist < nd && this.los(cur.x, cur.y, e.x, e.y - 2)) { nd = dist; nxt = e; }
      }
      target = nxt;
    }
    this.fxs.push({ type: 'chain', pts, t: 0, max: 0.18 });
  }

  addBolt(pts: { x: number; y: number }[], a: { x: number; y: number }, b: { x: number; y: number }) {
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(2, Math.floor(dist / 7));
    const nx = -(b.y - a.y) / (dist || 1); const ny = (b.x - a.x) / (dist || 1);
    for (let i = 1; i < n; i++) {
      const t = i / n; const o = rnd(-4, 4);
      pts.push({ x: a.x + (b.x - a.x) * t + nx * o, y: a.y + (b.y - a.y) * t + ny * o });
    }
    pts.push(b);
  }

  // ------------------------------------------------------------ skills
  useSkill() {
    const p = this.player;
    if (p.skillCd > 0 || this.state !== 'playing') return;
    const id = p.hero.id;
    p.skillCd = p.hero.skillCd;
    sfx('skill');
    if (id === 'knight') {
      p.dual = 8;
      this.fxs.push({ type: 'ring', x: p.x, y: p.y, r0: 4, r1: 30, t: 0, max: 0.4, color: '#ffc83d' });
      this.text(p.x, p.y - 16, tr('ДВОЙНОЙ ОГОНЬ!'), '#ffc83d');
    } else if (id === 'rogue') {
      const ax = this.axis();
      let dx = ax.x; let dy = ax.y;
      if (!dx && !dy) { dx = Math.cos(p.aim); dy = Math.sin(p.aim); }
      const l = Math.hypot(dx, dy);
      p.dash = { t: 0.2, dx: dx / l, dy: dy / l };
      p.invuln = Math.max(p.invuln, 0.45);
      p.buff = 4;
      sfx('dash');
      this.text(p.x, p.y - 16, tr('ЯРОСТЬ!'), '#7be6a0');
    } else if (id === 'paladin') {
      p.invuln = Math.max(p.invuln, 2.5);
      p.hp = Math.min(p.maxHp, p.hp + 1);
      this.fxs.push({ type: 'ring', x: p.x, y: p.y, r0: 6, r1: 40, t: 0, max: 0.5, color: '#ffe36b' });
      this.text(p.x, p.y - 16, tr('ЩИТ!'), '#ffe36b');
      this.pfx(p.x, p.y, 16, '#ffe36b', 70, 0.5, 2, 0, true);
    } else if (id === 'hunter') {
      p.buff = 8;
      this.fxs.push({ type: 'ring', x: p.x, y: p.y, r0: 4, r1: 26, t: 0, max: 0.35, color: '#b07a4a' });
      this.text(p.x, p.y - 16, tr('АЗАРТ!'), '#e8b070');
    } else if (id === 'berserker') {
      if (p.rageT <= 0) p.mods.dmg *= 1.6;
      p.rageT = 6;
      this.shake(3);
      this.fxs.push({ type: 'ring', x: p.x, y: p.y, r0: 6, r1: 36, t: 0, max: 0.4, color: '#ff4a4a' });
      this.text(p.x, p.y - 16, tr('ЯРОСТЬ!'), '#ff6a5a');
    } else if (id === 'wizard') {
      sfx('nova');
      this.shake(5);
      this.fxs.push({ type: 'ring', x: p.x, y: p.y, r0: 4, r1: 110, t: 0, max: 0.5, color: '#c9a0ff' });
      this.fxs.push({ type: 'ring', x: p.x, y: p.y, r0: 2, r1: 80, t: 0, max: 0.4, color: '#ffffff' });
      this.pfx(p.x, p.y, 40, '#c9a0ff', 160, 0.6, 2, 0, true);
      for (const e of this.enemies) {
        if (e.dead || e.spawn > 0) continue;
        const dx = e.x - p.x; const dy = e.y - p.y; const dist = Math.hypot(dx, dy);
        if (dist < 110 && this.clearLine(p.x, p.y - 2, e.x, e.y - 2)) this.damageEnemy(e, 26 * p.mods.dmg, { crit: false, kx: dx / (dist || 1), ky: dy / (dist || 1), knock: 220, slow: 2 });
      }
      this.bullets = this.bullets.filter((b) => b.friendly || Math.hypot(b.x - p.x, b.y - p.y) > 115);
      p.invuln = Math.max(p.invuln, 0.3);
    } else if (id === 'raven') {
      if (p.rateT <= 0) p.mods.rate *= 1.8;
      p.rateT = 6;
      this.fxs.push({ type: 'ring', x: p.x, y: p.y, r0: 4, r1: 34, t: 0, max: 0.4, color: '#7fa6ff' });
      this.text(p.x, p.y - 16, tr('РОЙ!'), '#7fa6ff');
      this.pfx(p.x, p.y, 14, '#7fa6ff', 80, 0.5, 2, 0, true);
    } else if (id === 'thunder') {
      // молнии бьют по случайным врагам текущей комнаты
      const live = this.enemies.filter((e) => !e.dead && e.spawn <= 0 && this.curRoom && e.room === this.curRoom.id);
      for (let i = live.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [live[i], live[j]] = [live[j], live[i]]; }
      for (const e of live.slice(0, 5)) {
        this.fxs.push({ type: 'ring', x: e.x, y: e.y, r0: 2, r1: 18, t: 0, max: 0.3, color: '#7fd3ff' });
        this.pfx(e.x, e.y - 4, 10, '#bfe9ff', 90, 0.35, 2, 0, true);
        this.damageEnemy(e, 30 * p.mods.dmg, { crit: false });
      }
      this.shake(4);
      this.text(p.x, p.y - 16, tr('ГРОЗА!'), '#7fd3ff');
    } else if (id === 'aurel') {
      // остановка времени: враги рядом замедлены на 4 с, герой неуязвим 2 с
      for (const e of this.enemies) {
        if (e.dead || e.spawn > 0) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) < 160) e.slow = Math.max(e.slow, 4);
      }
      p.invuln = Math.max(p.invuln, 2);
      this.fxs.push({ type: 'ring', x: p.x, y: p.y, r0: 6, r1: 160, t: 0, max: 0.6, color: '#ffd966' });
      this.text(p.x, p.y - 16, tr('ОСТАНОВКА!'), '#ffd966');
      this.pfx(p.x, p.y, 24, '#ffe9a0', 100, 0.6, 2, 0, true);
    } else if (id === 'engineer') {
      this.turrets.push({ x: p.x + Math.cos(p.aim) * 14, y: p.y + Math.sin(p.aim) * 14, t: 10, cd: 0.3, aim: 0 });
      const tu = this.turrets[this.turrets.length - 1];
      if (this.boxBlocked(tu.x, tu.y, 4)) { const f = this.freeNear(tu.x, tu.y); tu.x = f.x; tu.y = f.y; }
      this.fxs.push({ type: 'ring', x: tu.x, y: tu.y, r0: 2, r1: 20, t: 0, max: 0.3, color: '#52f0ff' });
      this.text(p.x, p.y - 16, tr('ТУРЕЛЬ!'), '#52f0ff');
    }
  }

  updateTurrets(dt: number) {
    const here = this.nearRoom(this.player.x, this.player.y);
    for (const t of this.turrets) {
      t.t -= dt; t.cd -= dt;
      // the turret only works inside the player's current room, so it can never shoot into other rooms
      const tr = this.nearRoom(t.x, t.y);
      if (!tr || tr !== here) continue;
      let best: Enemy | null = null; let bd = 170;
      for (const e of this.enemies) {
        if (e.dead || e.spawn > 0 || this.level.rooms[e.room] !== tr) continue;
        const d = Math.hypot(e.x - t.x, e.y - t.y);
        if (d < bd && this.los(t.x, t.y - 2, e.x, e.y - 2)) { bd = d; best = e; }
      }
      if (best) {
        t.aim = Math.atan2(best.y - t.y, best.x - t.x);
        if (t.cd <= 0) {
          t.cd = 0.2;
          const a = t.aim + rnd(-0.05, 0.05);
          this.mkBullet({ x: t.x + Math.cos(a) * 8, y: t.y - 3 + Math.sin(a) * 8, vx: Math.cos(a) * 280, vy: Math.sin(a) * 280, dmg: 4 * this.player.mods.dmg, life: 0.7, style: 'smg' });
          sfx('shoot2', 0.5);
        }
      }
    }
    this.turrets = this.turrets.filter((t) => t.t > 0);
  }

  // ------------------------------------------------------------ interaction
  interactTarget(): { kind: 'chest' | 'drop' | 'portal'; ref: any; x: number; y: number } | null {
    const p = this.player;
    let best: any = null; let bd = 22;
    for (const c of this.chests) {
      if (c.open) continue;
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < bd) { bd = d; best = { kind: 'chest', ref: c, x: c.x, y: c.y }; }
    }
    for (const dr of this.drops) {
      const d = Math.hypot(dr.x - p.x, dr.y - p.y);
      if (d < bd && dr.t > 0.4) { bd = d; best = { kind: 'drop', ref: dr, x: dr.x, y: dr.y }; }
    }
    if (this.portal) {
      const d = Math.hypot(this.portal.x - p.x, this.portal.y - p.y);
      if (d < 26 && d < bd + 8) { bd = d; best = { kind: 'portal', ref: this.portal, x: this.portal.x, y: this.portal.y }; }
    }
    return best;
  }

  updatePrompt() {
    const t = this.interactTarget();
    if (!t) { this.prompt = null; return; }
    if (t.kind === 'chest') this.prompt = { text: tr('E — открыть сундук'), x: t.x, y: t.y - 14, color: '#ffe9a0' };
    else if (t.kind === 'portal') this.prompt = { text: tr('E — войти в портал'), x: t.x, y: t.y - 28, color: '#9ff' };
    else {
      const d = (t.ref as WeaponDrop).def;
      this.prompt = { text: tr('E — взять: {v0}', { v0: tr(d.name) }), x: t.x, y: t.y - 14, color: '#fff' };
    }
  }

  interact() {
    const t = this.interactTarget();
    if (!t) return;
    const p = this.player;
    if (t.kind === 'chest') {
      const c = t.ref as Chest;
      c.open = true; c.t = 0;
      sfx('chest');
      const def = rollWeapon(c.tier, this.floor);
      const dp = this.freeNear(c.x, c.y + 10);
      this.drops.push({ x: dp.x, y: dp.y, def, t: 0 });
      this.pfx(c.x, c.y, 18, '#ffe36b', 90, 0.6, 2, 0, true);
      for (let i = 0; i < 3 + c.tier * 2; i++) this.spawnPickup(c.x, c.y, 'coin', 1);
      if (Math.random() < 0.6) this.spawnPickup(c.x, c.y, 'energy', 15);
    } else if (t.kind === 'drop') {
      const dr = t.ref as WeaponDrop;
      this.drops = this.drops.filter((x) => x !== dr);
      sfx('pick');
      if (!p.weapons[1]) { p.weapons[1] = { def: dr.def, cd: 0 }; p.cur = 1; }
      else {
        const old = p.weapons[p.cur]!;
        this.drops.push({ x: p.x, y: p.y + 6, def: old.def, t: 0 });
        p.weapons[p.cur] = { def: dr.def, cd: 0 };
      }
      p.charge = 0; p.spin = 0;
      this.text(p.x, p.y - 16, dr.def.name, '#fff');
      this.pfx(p.x, p.y, 10, '#ffffff', 60, 0.4, 1, 0, true);
    } else if (t.kind === 'portal') {
      this.nextFloor();
    }
  }

  nextFloor() {
    if (this.pendingFloor) return;
    sfx('portal');
    this.pendingFloor = true; this.fadeDir = 1;
    const p = this.player;
    p.energy = Math.min(p.maxEnergy, p.energy + p.maxEnergy * 0.5);
    p.armor = p.maxArmor;
  }

  // ------------------------------------------------------------ rooms & waves
  updateRooms(dt: number) {
    const p = this.player;
    // страховка: враг, оказавшийся в стене, пустоте или за картой, возвращается в свободное место своей комнаты
    // (иначе он живёт в комнате, недостижим и комната никогда не очистится)
    const lv = this.level;
    for (const e of this.enemies) {
      if (e.dead || e.spawn > 0 || e.def.immovable) continue;
      const tx = Math.floor(e.x / T); const ty = Math.floor(e.y / T);
      const solid = tx < 0 || ty < 0 || tx >= lv.mw || ty >= lv.mh || lv.tiles[ty * lv.mw + tx] === 0 || lv.tiles[ty * lv.mw + tx] === 2;
      const room = lv.rooms[e.room];
      if (!solid || !room) continue;
      const spot = this.freeSpot(room, 0, 3);
      e.x = spot.x; e.y = spot.y; e.vx = 0; e.vy = 0; e.stuckT = 0;
    }
    const inside = this.roomAt(p.x, p.y, 10);
    if (inside && !inside.visited) inside.visited = true;
    this.curRoom = this.nearRoom(p.x, p.y);
    if (inside && inside.state === 'idle' && (inside.type === 'combat' || inside.type === 'boss' || inside.type === 'trial')) {
      inside.state = 'active';
      inside.delay = 0.7;
      if (inside.trial) {
        inside.trialT = TRIAL_TIME;
        this.banner = { text: tr('ИСПЫТАНИЕ'), sub: tr('Продержись {v0} секунд', { v0: TRIAL_TIME }), t: 2.5 };
      }
      this.setDoors(inside, true);
      sfx('door');
      if (inside.type === 'boss') { sfx('boss'); this.shake(4); }
    }
    for (const r of this.level.rooms) {
      if (r.state !== 'active') continue;
      if (r.delay > 0) { r.delay -= dt; if (r.delay <= 0) this.spawnWave(r); continue; }
      if (r.trial) {
        r.trialT = (r.trialT ?? TRIAL_TIME) - dt;
        if (r.trialT <= 0) { this.clearRoom(r); continue; }
      }
      const alive = this.enemies.some((e) => !e.dead && e.room === r.id);
      if (alive) r.emptyT = 0;
      else if (r.wave < r.waves) { r.delay = 0.9; r.emptyT = 0; }
      else {
        // short breather before the room counts as cleared, even if the last enemy died this very tick
        r.emptyT += dt;
        if (r.emptyT >= (r.type === 'boss' ? 0.5 : 0.4)) this.clearRoom(r);
      }
    }
  }

  setDoors(r: Room, closed: boolean) {
    const lv = this.level;
    for (const d of r.doors) {
      d.closed = closed;
      for (const t of d.tiles) lv.blk[t.y * lv.mw + t.x] = closed ? 1 : 0;
    }
  }

  updateDoors(dt: number) {
    for (const d of this.level.doors) {
      if (d.closed && d.open > 0) d.open = Math.max(0, d.open - dt * 3);
      if (!d.closed && d.open < 1) d.open = Math.min(1, d.open + dt * 3);
    }
  }

  freeSpot(r: Room, minFromPlayer = 80, margin = 2): { x: number; y: number } {
    const p = this.player;
    for (let i = 0; i < 40; i++) {
      const x = (r.x + margin + Math.random() * (r.w - margin * 2)) * T;
      const y = (r.y + margin + Math.random() * (r.h - margin * 2)) * T;
      if (this.boxBlocked(x, y, 8)) continue;
      if (Math.hypot(x - p.x, y - p.y) < minFromPlayer && i < 30) continue;
      return { x, y };
    }
    return { x: (r.x + r.w / 2) * T, y: (r.y + r.h / 2) * T };
  }

  spawnWave(r: Room) {
    r.wave++;
    sfx('spawn');
    if (r.type === 'boss') {
      const id = this.floor >= WIN_FLOOR ? 'finalBoss' : BOSS_ORDER[(this.floor - 1) % BOSS_ORDER.length];
      const b = this.spawnEnemy(id, (r.x + r.w / 2) * T, (r.y + r.h / 2 - 3) * T, r.id);
      b.spawn = 1.2;
      this.boss = b;
      this.banner = id === 'finalBoss'
        ? { text: tr('ФИНАЛЬНЫЙ БОСС'), sub: tr('Фаза 1 · {v0}', { v0: tr(FINAL_PHASE_NAMES[0]) }), t: 3.5 }
        : { text: tr(ENEMIES[id].name).toUpperCase(), sub: tr('БОСС'), t: 3 };
      return;
    }
    const f = this.floor;
    let budget = 4.5 + f * 1.6 + Math.random() * 2 + (r.wave - 1) * 0.8;
    const pool = SPAWNABLE.filter((e) => e.minFloor <= f);
    const total = pool.reduce((a, e) => a + e.weight, 0);
    let n = 0;
    while (budget > 0.8 && n < 14) {
      let x = Math.random() * total; let def = pool[0];
      for (const e of pool) { x -= e.weight; if (x <= 0) { def = e; break; } }
      if (def.cost > budget + 1.2 && n > 0) { budget -= 0.5; continue; }
      budget -= def.cost; n++;
      const pos = this.freeSpot(r, 70);
      const e = this.spawnEnemy(def.id, pos.x, pos.y, r.id);
      e.spawn = 0.8 + Math.random() * 0.4;
      if (f >= 2 && !def.boss && Math.random() < 0.08 + f * 0.01 && def.id !== 'ogre') {
        e.elite = true; e.hp *= 2; e.maxHp *= 2;
      }
    }
  }

  spawnEnemy(id: string, x: number, y: number, room: number): Enemy {
    const def = ENEMIES[id];
    const f = this.floor;
    const scale = def.boss ? 1 + 0.3 * (f - 1) : 1 + 0.17 * (f - 1);
    const hp = def.hp * scale;
    const e: Enemy = {
      id: this.nextId++, def, x, y, vx: 0, vy: 0, mx: 0, my: 0, hp, maxHp: hp, r: def.r, t: Math.random() * 2, st: 'idle', stT: 0.5 + Math.random(),
      cd: 1 + Math.random(), cd2: 0, face: 1, flash: 0, burn: 0, burnT: 0, slow: 0, elite: false, spawn: 0, anim: Math.random() * 5, aim: 0, warn: 0,
      z: 0, alpha: 1, room, dead: false, contactCd: 0.5, n: 0, tx: x, ty: y, invuln: false, squash: 0, seed: Math.random() * 100,
      stuckT: 0, steerT: 0, steerA: 0, jam: 0, phase: 1, pend: [], walkPhase: Math.random() * 4, walkBlend: 0, bobY: 0, dying: 0, bornT: 0,
    };
    this.enemies.push(e);
    return e;
  }

  clearRoom(r: Room) {
    r.state = 'cleared';
    this.setDoors(r, false);
    sfx('door', 0.7);
    if (r.trial) {
      const n = 5 + Math.floor(Math.random() * 6); // 5–10 искр за испытание
      this.stats.sparks += n;
      this.banner = { text: tr('ИСПЫТАНИЕ ПРОЙДЕНО'), sub: tr('+{n} 🔶', { n }), t: 2.5 };
      sfx('coin', 0.9);
    }
    // vacuum: leftover loot flies to the player from anywhere
    this.vacuumT = 3;
    const cx = (r.x + r.w / 2) * T; const cy = (r.y + r.h / 2) * T;
    if (r.type === 'boss') {
      this.portal = { x: cx, y: cy, t: 0 };
      this.chests.push({ x: cx + 36, y: cy + 10, tier: 2, open: false, t: 0 });
      this.spawnPickup(cx, cy + 20, 'heart', 2);
      this.boss = null;
      this.bossBuff = true;
      this.shake(6);
      this.banner = { text: tr('ПОБЕДА!'), sub: tr('Выберите награду'), t: 2.5 };
      sfx('win');
      this.vacuumT = 5;
      // the whole floor calms down: leftover enemies in other rooms crumble away
      for (const e of this.enemies) {
        if (e.dead) continue;
        this.pfx(e.x, e.y, 8, '#ffffff', 60, 0.35, 1, 0, true);
        this.killEnemy(e, true);
      }
      for (const o of this.level.rooms) if (o.state === 'active') { o.state = 'cleared'; this.setDoors(o, false); }
      this.bullets = this.bullets.filter((b) => b.friendly);
      setMusic('explore');
      if (this.floor >= WIN_FLOOR && !this.victory) {
        this.victory = true;
        this.pendingPerk = true;
        this.winDelay = 1.6;
      } else {
        this.perkDelay = 0.9;
      }
      return;
    }
    // rewards
    const roll = Math.random();
    if (roll < 0.3 + Math.min(0.1, this.floor * 0.02)) {
      this.chests.push({ x: cx, y: cy, tier: this.floor >= 3 && Math.random() < 0.3 ? 1 : 0, open: false, t: 0 });
    }
    if (Math.random() < 0.35) this.spawnPickup(cx + 20, cy, 'heart', 2);
    for (let i = 0; i < 3; i++) this.spawnPickup(cx, cy, 'energy', 10);
    for (let i = 0; i < 4; i++) this.spawnPickup(cx, cy, 'coin', 1);
  }

  offerPerks() {
    if (this.state === 'dead') return;
    this.offeredBuff = this.bossBuff;
    const pool = this.bossBuff ? WEAPON_BUFFS : PERKS;
    this.bossBuff = false;
    const opts = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
    this.state = 'perk';
    this.mouse.down = false;
    this.cb.onPerks(opts);
  }
  choosePerk(id: string) {
    const pk = [...PERKS, ...WEAPON_BUFFS].find((x) => x.id === id);
    if (pk) { pk.apply(this.player); this.text(this.player.x, this.player.y - 18, pk.name, '#ffe36b'); sfx('pick'); }
    this.pendingPerk = false;
    this.state = 'playing';
    // после баффа оружия сразу показываем обычный выбор перков
    if (this.offeredBuff) { this.offeredBuff = false; this.perkDelay = 0.4; }
  }
  continueAfterWin() {
    this.state = 'playing';
    this.offerPerks();
  }

  statsNow(): Stats {
    return { kills: this.stats.kills, coins: this.player.coins, time: this.stats.time, sparks: this.stats.sparks, floor: this.floor, hero: this.player.hero.name, best: this.bestFloor, streak: this.bestStreak, killsBy: { ...this.killsBy } };
  }

  // ------------------------------------------------------------ enemies
  updateEnemies(dt: number) {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.t += dt; e.anim += dt;
      e.flash = Math.max(0, e.flash - dt);
      e.contactCd -= dt; e.warn = Math.max(0, e.warn - dt);
      if (e.spawn > 0) { e.spawn -= dt; continue; }
      if (e.burn > 0) {
        e.burn -= dt; e.burnT -= dt;
        if (Math.random() < 0.4) this.parts.push({ x: e.x + rnd(-3, 3), y: e.y - 2, vx: 0, vy: -20, life: 0.3, max: 0.3, color: Math.random() < 0.5 ? '#ff9a3c' : '#ffd23f', size: 1, grav: -30, fric: 1 });
        if (e.burnT <= 0) { e.burnT = 0.4; this.damageEnemy(e, 2 * p.mods.dmg, { crit: false, kx: 0, ky: 0, knock: 0, quiet: true }); if (e.dead) continue; }
      }
      if (e.slow > 0) { e.slow -= dt; if (Math.random() < 0.15) this.parts.push({ x: e.x + rnd(-4, 4), y: e.y + rnd(-4, 4), vx: 0, vy: 10, life: 0.4, max: 0.4, color: '#bdf2ff', size: 1, grav: 0, fric: 1 }); }
      // enemies of other rooms stay put and ignore the player (no cross-room sniping or attacks through walls)
      if (!this.engages(e)) {
        const gx = e.x; const gy = e.y;
        e.vx *= Math.exp(-9 * dt); e.vy *= Math.exp(-9 * dt);
        if (!e.def.immovable) { this.moveBox(e, e.vx * dt, 0, 4); this.moveBox(e, 0, e.vy * dt, 4); }
        e.st = 'idle'; e.invuln = false; e.alpha = 1;
        this.animateEnemyWalk(e, Math.hypot(e.x - gx, e.y - gy), dt);
        continue;
      }
      e.aim = Math.atan2(p.y - e.y, p.x - e.x);
      if (Math.cos(e.aim) !== 0) e.face = Math.cos(e.aim) >= 0 ? 1 : -1;
      const spd = e.slow > 0 ? 0.5 : 1;
      e.mx = 0; e.my = 0;
      runAI(this, e, dt, spd);
      if (e.dead) continue;
      const ex0 = e.x; const ey0 = e.y;
      if (!e.def.immovable) {
        const hw = Math.min(e.r - 1, 6);
        let wantX = (e.mx + e.vx) * dt; let wantY = (e.my + e.vy) * dt;
        let want = Math.hypot(wantX, wantY);
        // obstacle steering: an enemy that keeps pushing into a pillar/crate/corner slides around it instead of getting stuck
        if (e.steerT > 0) {
          e.steerT -= dt;
          const c = Math.cos(e.steerA); const sn = Math.sin(e.steerA);
          const rx = wantX * c - wantY * sn; const ry = wantX * sn + wantY * c;
          wantX = rx; wantY = ry;
          if (e.steerT <= 0) e.steerA = 0;
        }
        const ox = e.x; const oy = e.y;
        this.moveBox(e, wantX, 0, hw);
        this.moveBox(e, 0, wantY, hw);
        e.vx *= Math.exp(-9 * dt); e.vy *= Math.exp(-9 * dt);
        if (want > 0.15 && e.def.speed > 0) {
          const moved = Math.hypot(e.x - ox, e.y - oy);
          // застрял в кармане между препятствиями больше секунды — переносим в ближайшую свободную точку к игроку
          if (moved < want * 0.2) { e.jam += dt; if (e.jam > 1) { this.unjam(e, hw); e.jam = 0; } } else e.jam = 0;
          if (moved < want * 0.35) {
            e.stuckT += dt;
            if (e.stuckT > 0.1 && e.steerT <= 0) {
              // turn towards the side that brings us closer to the player, hold it briefly
              const base = Math.atan2(wantY, wantX);
              const pd0 = Math.hypot(p.x - e.x, p.y - e.y);
              let bestA = 0; let bestD = Infinity;
              for (const off of [1.25, -1.25, 2.1, -2.1]) {
                const a = base + off;
                const tx = e.x + Math.cos(a) * 6; const ty = e.y + Math.sin(a) * 6;
                if (this.boxBlocked(tx, ty, hw)) continue;
                const dd = Math.hypot(p.x - tx, p.y - ty);
                if (dd < bestD) { bestD = dd; bestA = off; }
              }
              if (bestD !== Infinity && bestD <= pd0 + 12) { e.steerA = bestA; e.steerT = 0.4; }
              else { e.steerA = (e.id % 2 ? 1.9 : -1.9); e.steerT = 0.4; }
              e.stuckT = 0;
            }
          } else e.stuckT = Math.max(0, e.stuckT - dt * 2);
        }
      }
      this.animateEnemyWalk(e, Math.hypot(e.x - ex0, e.y - ey0), dt);
      // contact
      if (e.def.contact > 0 && e.contactCd <= 0 && e.z < 4 && e.alpha > 0.8) {
        const d = Math.hypot(p.x - e.x, p.y - e.y);
        if (d < e.r + 4.5 && this.los(e.x, e.y, p.x, p.y)) { this.hurtPlayer(e.def.contact, e.x, e.y); e.contactCd = 1; }
      }
    }
    // separation
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      if (a.dead || a.def.immovable || a.spawn > 0) continue;
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j];
        if (b.dead || b.spawn > 0) continue;
        const dx = b.x - a.x; const dy = b.y - a.y;
        const min = (a.r + b.r) * 0.85;
        const d2 = dx * dx + dy * dy;
        if (d2 < min * min && d2 > 0.01) {
          const d = Math.sqrt(d2); const push = ((min - d) / min) * 40 * dt;
          const nx = dx / d; const ny = dy / d;
          this.moveBox(a, -nx * push, -ny * push, 3);
          if (!b.def.immovable) this.moveBox(b, nx * push, ny * push, 3);
        }
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead || e.dying > 0);
  }

  eshoot(e: Enemy, ang: number, speed: number, style: string, dmg = 1, r = 2.5, life = 4) {
    this.mkBullet({ x: e.x + Math.cos(ang) * 6, y: e.y - 2 + Math.sin(ang) * 6, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, dmg, r, life, friendly: false, style });
  }
  ring(e: Enemy, n: number, speed: number, style: string, off = 0, dmg = 1) {
    for (let i = 0; i < n; i++) this.eshoot(e, off + (i / n) * Math.PI * 2, speed, style, dmg);
  }
  // true if an enemy shot can hurt the player right now: same room (or open line of sight, no walls/props between)
  shotReaches(bx: number, by: number) {
    const p = this.player;
    return this.clearLine(bx, by, p.x, p.y - 2);
  }
  // line clear of solid ground only (walls, closed doors, void) — used for "no damage through walls"
  clearLine(x0: number, y0: number, x1: number, y1: number) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(2, Math.ceil(d / 5));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (this.solidAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
    }
    return true;
  }

  damageEnemy(e: Enemy, dmg: number, o: { crit?: boolean; kx?: number; ky?: number; knock?: number; burn?: number; slow?: number; quiet?: boolean; noFlashText?: boolean }) {
    if (e.dead || e.spawn > 0 || e.invuln) return;
    e.hp -= dmg;
    e.flash = 0.09;
    const mass = e.def.boss ? 6 : Math.max(0.6, e.r / 5);
    if (o.knock && !e.def.immovable) { e.vx += (o.kx || 0) * o.knock / mass; e.vy += (o.ky || 0) * o.knock / mass; }
    if (o.burn) { e.burn = Math.max(e.burn, o.burn); }
    if (o.slow) e.slow = Math.max(e.slow, o.slow);
    if (!o.quiet) {
      this.text(e.x, e.y - e.r - 6, String(Math.max(1, Math.round(dmg))), o.crit ? '#ffe36b' : '#ffffff', o.crit ? 1.4 : 1, 'dmg');
      sfx(o.crit ? 'crit' : 'hit', 0.6);
      this.pfx(e.x, e.y - 2, o.crit ? 6 : 3, ENEMY_COLORS[e.def.id] || '#fff', 60, 0.25, 1, 120);
    }
    if (e.hp <= 0) this.killEnemy(e, false);
  }

  killEnemy(e: Enemy, silent: boolean) {
    if (e.dead) return;
    e.dead = true;
    e.dying = e.def.boss ? 0.5 : 0.34; // успевает схлопнуться и погаснуть
    e.squash = 1;
    const col = ENEMY_COLORS[e.def.id] || '#fff';
    this.stats.kills++;
    this.killsBy[e.def.id] = (this.killsBy[e.def.id] || 0) + 1;
    const big = e.def.boss ? 3 : 1;
    this.pfx(e.x, e.y - 2, 16 * big, col, 110, 0.6, 2, 150);
    this.pfx(e.x, e.y - 2, 8 * big, '#ffffff', 80, 0.25, 1, 0, true);
    paintDecal(this.mapCtx, e.x, e.y + 3, e.def.id.startsWith('slime') ? 'rgba(80,200,100,0.5)' : e.def.id === 'skeleton' ? 'rgba(220,220,200,0.45)' : 'rgba(150,30,40,0.5)', e.r + 4, 8);
    if (silent) return;
    sfx('kill', 0.7);
    this.hitstop = Math.max(this.hitstop, e.def.boss ? 0.16 : 0.025);
    // kill streak: consecutive kills within 3s build a combo with a coin multiplier
    const prevMult = this.comboMult();
    this.streak++;
    this.streakT = 3;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    this.killFlash = e.def.boss ? 1 : 0.45;
    if (this.streak >= 3 && !silent) {
      const mult = this.comboMult();
      const bonus = this.streak * mult;
      this.player.coins += bonus;
      this.stats.coins += bonus;
      if (mult > prevMult) {
        // combo level up: big banner, fanfare, shockwave around the player
        this.comboBanner = { n: this.comboMult(), t: 1.6 };
        this.fxs.push({ type: 'ring', x: this.player.x, y: this.player.y, r0: 4, r1: 44, t: 0, max: 0.4, color: '#ffb02e' });
        this.pfx(this.player.x, this.player.y - 4, 14, '#ffb02e', 90, 0.6, 1, -60, true);
        sfx('pick', 1);
        this.shake(1.5);
      } else if (this.streak % 5 === 0) {
        this.text(this.player.x, this.player.y - 20, tr('СЕРИЯ x{v0}!', { v0: this.streak }), '#ffb02e', 1.5);
        sfx('pick', 0.8);
      }
    }
    // loot
    const n = rndi(e.def.coins[0], e.def.coins[1]) * (e.elite ? 2 : 1);
    for (let i = 0; i < n; i++) this.spawnPickup(e.x, e.y, 'coin', 1);
    if (Math.random() < (e.elite ? 1 : 0.5) || e.def.boss) this.spawnPickup(e.x, e.y, 'energy', 12);
    if (Math.random() < (e.elite ? 0.3 : 0.05)) this.spawnPickup(e.x, e.y, 'heart', 2);
    const p = this.player;
    if (p.mods.vamp > 0 && Math.random() < p.mods.vamp && p.hp < p.maxHp) { p.hp++; this.text(p.x, p.y - 16, '+1', '#ff6a7a'); sfx('heal', 0.5); }
    if (e.def.id === 'slime') {
      for (let i = 0; i < 2; i++) {
        const c = this.spawnEnemy('slimeS', e.x + rnd(-6, 6), e.y + rnd(-6, 6), e.room);
        c.vx = rnd(-80, 80); c.vy = rnd(-80, 80); c.hp *= 1;
      }
    }
    if (e.def.id === 'bomber') this.explode(e.x, e.y, 34, 18, false, 0, 1);
    if (e.def.boss) {
      this.shake(8); sfx('explode');
      this.fxs.push({ type: 'blast', x: e.x, y: e.y, r: 40, t: 0, max: 0.5 });
      this.pfx(e.x, e.y, 60, col, 200, 1, 3, 100);
      this.bullets = this.bullets.filter((b) => b.friendly);
      // leftover minions die quietly (counted as kills, no streak/coin bonus), limited to a reasonable amount of loot
      let extras = 0;
      for (const m of this.enemies) {
        if (m === e || m.dead || m.room !== e.room) continue;
        if (extras++ < 4) this.killEnemy(m, true);
        else { m.dead = true; this.stats.kills++; this.pfx(m.x, m.y, 6, '#ffffff', 60, 0.3, 1, 0, true); }
      }
    }
  }

  // coin multiplier from the current streak: x1 below 5 kills, then x2, x3 ... capped at x4
  comboMult() { return Math.min(4, 1 + Math.floor(this.streak / 5)); }

  spawnPickup(x: number, y: number, type: Pickup['type'], val: number) {
    const a = Math.random() * Math.PI * 2; const s = rnd(30, 90);
    const f = this.freeNear(x, y);
    this.pickups.push({ x: f.x, y: f.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, type, val, t: 0 });
  }

  updatePickups(dt: number) {
    const p = this.player;
    const vac = this.vacuumT > 0;
    this.vacuumT = Math.max(0, this.vacuumT - dt);
    for (const k of this.pickups) {
      k.t += dt;
      const dx = p.x - k.x; const dy = p.y - k.y;
      const d = Math.hypot(dx, dy);
      const mag = (k.type === 'heart' ? 30 : 46) * p.mods.magnet;
      const needed = !(k.type === 'energy' && p.energy >= p.maxEnergy) && !(k.type === 'heart' && p.hp >= p.maxHp);
      // vacuum reaches across walls so no loot is ever lost in a corner
      const pulled = vac && needed && k.type !== 'heart';
      if (k.t > 0.35 && needed && (d < mag || pulled)) {
        const s = (pulled ? 150 + Math.min(420, d * 2.5) : 220) * dt;
        const st = Math.min(s, d);
        k.x += (dx / (d || 1)) * st; k.y += (dy / (d || 1)) * st;
        if (pulled && d > 24 && Math.random() < 0.3) this.parts.push({ x: k.x, y: k.y, vx: 0, vy: 0, life: 0.2, max: 0.2, color: k.type === 'energy' ? '#6ab0ff' : '#ffe36b', size: 1, grav: 0, fric: 1, glow: true });
      } else {
        const nx = k.x + k.vx * dt; const ny = k.y + k.vy * dt;
        if (!this.blockedAt(nx, k.y)) k.x = nx; else k.vx *= -0.5;
        if (!this.blockedAt(k.x, ny)) k.y = ny; else k.vy *= -0.5;
        k.vx *= Math.exp(-4 * dt); k.vy *= Math.exp(-4 * dt);
        // safety net: a pickup that somehow ended up inside a wall pops out to free floor
        if (this.blockedAt(k.x, k.y)) { const f = this.freeNear(k.x, k.y); k.x = f.x; k.y = f.y; }
      }
      if (d < 8 && k.t > 0.2) {
        if (k.type === 'coin') { p.coins += k.val; this.stats.coins += k.val; sfx('coin', 0.7); }
        else if (k.type === 'energy') { if (p.energy >= p.maxEnergy) continue; p.energy = Math.min(p.maxEnergy, p.energy + k.val); sfx('energy', 0.6); this.text(p.x, p.y - 14, `+${k.val}`, '#6ab0ff'); }
        else if (k.type === 'heart') { if (p.hp >= p.maxHp) continue; p.hp = Math.min(p.maxHp, p.hp + k.val); sfx('heal'); this.text(p.x, p.y - 14, `+${k.val} HP`, '#ff6a7a'); this.pfx(p.x, p.y, 8, '#ff6a7a', 40, 0.5, 1, -20); }
        else if (k.type === 'armor') { p.armor = Math.min(p.maxArmor, p.armor + k.val); sfx('armor'); }
        k.t = -999;
      }
    }
    this.pickups = this.pickups.filter((k) => k.t > -900);
    if (!vac) this.pickups = this.pickups.filter((k) => !(k.type === 'heart' && k.t > 25));
    for (const dr of this.drops) dr.t += dt;
    for (const c of this.chests) c.t += dt;
    if (this.portal) this.portal.t += dt;
  }

  // ---- кат-сцена смены фазы финального босса ----
  startPhaseCut(boss: Enemy, phase: number) {
    this.cut = { stage: 'intro', t: CUT_INTRO, clock: 0, zoom: 1, bars: 0, lines: PHASE_TALK[phase] ?? [], li: 0, chars: 0, boss, phase, switched: false };
    this.keys.clear(); this.mouse.down = false;
    boss.invuln = true; boss.st = 'phase'; boss.mx = 0; boss.my = 0; boss.flash = 0.35;
    this.shake(14); sfx('boss');
    this.pfx(boss.x, boss.y, 30, '#ff7a2a', 120, 0.6, 2, 0, true);
    this.fxs.push({ type: 'ring', x: boss.x, y: boss.y, r0: 8, r1: 120, t: 0, max: 0.7, color: '#ff7a2a' });
  }

  // дальше по диалогу: сначала дописать реплику, потом перейти к следующей
  cutAdvance() {
    const c = this.cut;
    if (!c || c.stage !== 'talk' || !c.lines.length) return;
    const line = c.lines[c.li];
    if (c.chars < tr(line.text).length) { c.chars = tr(line.text).length; return; }
    c.li++; c.chars = 0;
    if (c.li >= c.lines.length) this.enterCutOutro();
  }

  private enterCutOutro() {
    const c = this.cut!;
    c.stage = 'outro'; c.t = CUT_OUTRO;
    if (c.switched) return;
    c.switched = true;
    const b = c.boss;
    b.shownPhase = c.phase; b.flash = 0.25;
    this.shake(10); sfx('boss', 0.8);
    this.fxs.push({ type: 'ring', x: b.x, y: b.y, r0: 6, r1: 90, t: 0, max: 0.45, color: '#fff4c0' });
    this.pfx(b.x, b.y, 24, '#ffb040', 110, 0.5, 2, 0, true);
  }

  private updateCut(dt: number) {
    const c = this.cut!; const b = c.boss; const p = this.player;
    setMusic('boss');
    this.mouse.down = false;
    c.clock += dt; c.t -= dt;
    if (c.stage === 'intro' && c.t <= 0) { c.stage = 'talk'; c.t = 0; }
    if (c.stage === 'talk' && !c.lines.length) this.enterCutOutro();
    if (c.stage === 'talk') c.chars = Math.min(tr(c.lines[c.li].text).length, c.chars + dt * 38);
    if (c.stage === 'outro' && c.t <= 0) { this.endCut(); return; }
    // камера и полосы: наезд на середину между героем и боссом, в конце — назад к герою
    const on = c.stage !== 'outro';
    const kz = 1 - Math.pow(0.02, dt);
    c.zoom += ((on ? 1.3 : 1) - c.zoom) * kz;
    c.bars += ((on ? 1 : 0) - c.bars) * kz;
    const tx = on ? (p.x + b.x) / 2 : p.x; const ty = on ? (p.y + b.y) / 2 : p.y;
    const kc = 1 - Math.pow(0.02, dt);
    this.cam.x += (tx - this.cam.x) * kc; this.cam.y += (ty - this.cam.y) * kc;
    // босс приподнимается и парит
    b.z = 6 + 12 * Math.min(1, c.clock / 0.6) * (0.85 + 0.15 * Math.sin(c.clock * 2));
    b.flash = Math.max(0, b.flash - dt);
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }
    if (this.shakePow > 0.05) this.shakePow *= Math.exp(-9 * dt); else this.shakePow = 0;
    this.updateFx(dt);
  }

  private endCut() {
    const b = this.cut!.boss;
    this.cut = null;
    b.invuln = false; b.st = 'idle'; b.stT = 0.6; b.n = 0; b.z = 6;
  }

  updateFx(dt: number) {
    for (const k of this.parts) {
      k.life -= dt;
      k.vy += k.grav * dt;
      const f = Math.exp(-k.fric * dt);
      k.vx *= f; k.vy *= f;
      k.x += k.vx * dt; k.y += k.vy * dt;
    }
    this.parts = this.parts.filter((k) => k.life > 0);
    for (const f of this.fxs) f.t += dt;
    this.fxs = this.fxs.filter((f) => f.t < f.max);
    for (const t of this.texts) { t.t -= dt; t.y += t.vy * dt; t.vy *= Math.exp(-3 * dt); }
    this.texts = this.texts.filter((t) => t.t > 0);
    for (const pr of this.props) pr.flash = Math.max(0, pr.flash - dt);
  }

  // ------------------------------------------------------------ props
  damageProp(pr: Prop, dmg: number) {
    if (pr.kind === 'pillar') return;
    pr.hp -= dmg; pr.flash = 0.1;
    this.pfx(pr.x, pr.y, 3, pr.kind === 'crate' ? '#b07a3e' : '#c93a30', 50, 0.3, 1, 100);
    if (pr.hp > 0) return;
    const lv = this.level;
    lv.tiles[pr.ty * lv.mw + pr.tx] = 1;
    lv.blk[pr.ty * lv.mw + pr.tx] = 0;
    this.props = this.props.filter((x) => x !== pr);
    this.propMap.delete(pr.ty * lv.mw + pr.tx);
    if (pr.kind === 'crate') {
      this.pfx(pr.x, pr.y, 14, '#b07a3e', 90, 0.6, 2, 200);
      sfx('hit');
      if (Math.random() < 0.5) this.spawnPickup(pr.x, pr.y, 'coin', 1);
      if (Math.random() < 0.3) this.spawnPickup(pr.x, pr.y, 'energy', 8);
      if (Math.random() < 0.06) this.spawnPickup(pr.x, pr.y, 'heart', 2);
    } else {
      this.explode(pr.x, pr.y, 46, 34, false, 3, 2);
    }
  }

  explode(x: number, y: number, r: number, dmg: number, playerSafe: boolean, burn = 0, hurtP = 1) {
    sfx('explode', 0.8);
    this.shake(Math.min(8, r / 8));
    this.fxs.push({ type: 'blast', x, y, r, t: 0, max: 0.35 });
    this.pfx(x, y, Math.floor(r / 2), '#ffb040', r * 3, 0.5, 2, 0, true);
    this.pfx(x, y, Math.floor(r / 3), '#5a4a40', r * 1.5, 0.8, 3, -20);
    paintDecal(this.mapCtx, x, y, 'rgba(10,8,8,0.55)', r * 0.5, 10);
    for (const e of [...this.enemies]) {
      if (e.dead || e.spawn > 0) continue;
      const dx = e.x - x; const dy = e.y - y; const d = Math.hypot(dx, dy);
      if (d < r + e.r) {
        const fall = 1 - Math.min(0.5, d / (r + e.r) * 0.5);
        this.damageEnemy(e, dmg * fall, { crit: false, kx: dx / (d || 1), ky: dy / (d || 1), knock: 200, burn });
      }
    }
    for (const pr of [...this.props]) {
      if (pr.kind !== 'pillar' && Math.hypot(pr.x - x, pr.y - y) < r) this.damageProp(pr, 3);
    }
    if (!playerSafe) {
      const p = this.player;
      if (Math.hypot(p.x - x, p.y - y) < r * 0.9 && this.clearLine(x, y, p.x, p.y)) this.hurtPlayer(hurtP, x, y);
    }
  }

  // ------------------------------------------------------------ player damage
  hurtPlayer(dmg: number, sx: number, sy: number) {
    const p = this.player;
    if (p.invuln > 0 || p.dash || this.state !== 'playing') return;
    const absorb = Math.min(p.armor, dmg);
    p.armor -= absorb;
    const rest = dmg - absorb;
    p.hp -= rest;
    p.invuln = 0.9; p.armorT = 3.2; p.armorTick = 1.2; p.flash = 0.2;
    p.hurtT = 0.18; p.squashT = 0.22; // вздрагивание и приседание от удара
    const d = Math.hypot(p.x - sx, p.y - sy) || 1;
    p.vx += (p.x - sx) / d * 120; p.vy += (p.y - sy) / d * 120;
    this.shake(4);
    this.hitstop = 0.06;
    if (rest > 0) { sfx('hurt'); this.pfx(p.x, p.y, 10, '#e0463f', 90, 0.5, 2, 100); }
    else { sfx('armor'); this.pfx(p.x, p.y, 8, '#9fd8ff', 90, 0.4, 1, 0, true); }
    this.text(p.x, p.y - 12, `-${dmg}`, rest > 0 ? '#ff5a5a' : '#9fd8ff', 1.2, 'dmg');
    if (p.hp <= 0) this.die();
  }

  die() {
    this.state = 'dead';
    this.deadT = 0; this.deadSent = false;
    this.player.deathT = 0; this.player.trail.length = 0;
    setMusic('off');
    sfx('die');
    const p = this.player;
    this.pfx(p.x, p.y, 40, p.hero.color, 150, 1, 3, 100);
    this.bestFloor = Math.max(this.bestFloor, this.floor);
    try { localStorage.setItem('ember_best', String(this.bestFloor)); } catch { /* ignore */ }
  }

  // ------------------------------------------------------------ bullets
  // огненные кольца: стоя в полосе кольца, игрок получает урон раз в полсекунды
  updateFireRings(dt: number) {
    const p = this.player;
    for (const r of this.fireRings) {
      r.t -= dt; r.cd -= dt;
      const d = Math.hypot(p.x - r.x, p.y - r.y);
      if (d > 16 && d < 30 && r.cd <= 0) { r.cd = 0.5; this.hurtPlayer(1, r.x, r.y); }
    }
    if (this.fireRings.length) this.fireRings = this.fireRings.filter((r) => r.t > 0);
  }

  updateBullets(dt: number) {
    const p = this.player;
    const lv = this.level;
    for (const b of this.bullets) {
      b.life -= dt; b.spawn += dt;
      if (b.tracer) { b.tr.push({ x: b.x, y: b.y }); if (b.tr.length > 14) b.tr.shift(); }
      if (b.accel) { const s = 1 + b.accel * dt; b.vx *= s; b.vy *= s; }
      if (b.friction) { const s = Math.max(0, 1 - b.friction * dt); b.vx *= s; b.vy *= s; if (b.fuse && Math.hypot(b.vx, b.vy) < 12) { b.vx = 0; b.vy = 0; } }
      if (b.homing && b.friendly) {
        let best: Enemy | null = null; let bd = 150;
        for (const e of this.enemies) {
          if (e.dead || e.spawn > 0) continue;
          const d = Math.hypot(e.x - b.x, e.y - b.y);
          if (d < bd) { bd = d; best = e; }
        }
        if (best) {
          const sp = Math.hypot(b.vx, b.vy);
          const cur = Math.atan2(b.vy, b.vx);
          let da = Math.atan2(best.y - b.y, best.x - b.x) - cur;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          const na = cur + Math.max(-b.homing * dt, Math.min(b.homing * dt, da));
          b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
        }
      }
      // enemy shots fizzle out once the player has left the room they were fired in
      if (!b.friendly && b.spawn > 0.25 && Math.hypot(b.x - p.x, b.y - p.y) > 170) {
        const br = this.roomAt(b.x, b.y);
        if (br && br !== this.roomAt(p.x, p.y) && !this.clearLine(b.x, b.y, p.x, p.y - 2)) {
          this.pfx(b.x, b.y, 3, '#ff8a8a', 30, 0.2, 1, 0, true);
          b.life = 0;
          continue;
        }
      }
      if (b.boom) {
        if (b.boom.phase === 0) {
          if (Math.hypot(b.x - b.boom.ox, b.y - b.boom.oy) > b.boom.dist) { b.boom.phase = 1; b.hits = []; }
        } else {
          const dx = p.x - b.x; const dy = p.y - 2 - b.y; const d = Math.hypot(dx, dy);
          const sp = 260;
          b.vx = dx / (d || 1) * sp; b.vy = dy / (d || 1) * sp;
          if (d < 9) { b.life = 0; }
        }
        b.ang += dt * 20;
      } else {
        b.ang = Math.atan2(b.vy, b.vx);
      }
      if (b.pull) {
        b.tick -= dt;
        for (const e of this.enemies) {
          if (e.dead || e.spawn > 0 || e.def.immovable) continue;
          const dx = b.x - e.x; const dy = b.y - e.y; const d = Math.hypot(dx, dy);
          if (d < b.pull) { const s = (e.def.boss ? 30 : 110) * dt; this.moveBox(e, dx / (d || 1) * s, dy / (d || 1) * s, 3); }
        }
        if (b.tick <= 0) {
          b.tick = 0.16;
          for (const e of this.enemies) {
            if (e.dead || e.spawn > 0) continue;
            if (Math.hypot(b.x - e.x, b.y - e.y) < b.pull * 0.75) this.damageEnemy(e, b.dmg * p.mods.dmg, { crit: false, kx: 0, ky: 0, knock: 0 });
          }
          this.bullets.forEach((o) => { if (!o.friendly && Math.hypot(b.x - o.x, b.y - o.y) < b.pull) o.life = 0; });
        }
        if (Math.random() < 0.6) { const a = Math.random() * 6.28; this.parts.push({ x: b.x + Math.cos(a) * b.pull * 0.8, y: b.y + Math.sin(a) * b.pull * 0.8, vx: -Math.cos(a) * 70, vy: -Math.sin(a) * 70, life: 0.4, max: 0.4, color: '#b66cff', size: 1, grav: 0, fric: 0, glow: true }); }
      }
      const sp = Math.hypot(b.vx, b.vy);
      const steps = Math.max(1, Math.ceil((sp * dt) / 3));
      const sdt = dt / steps;
      for (let s = 0; s < steps && b.life > 0; s++) {
        const px = b.x; const py = b.y;
        b.x += b.vx * sdt; b.y += b.vy * sdt;
        // walls
        if (this.blockedAt(b.x, b.y)) {
          const key = Math.floor(b.y / T) * lv.mw + Math.floor(b.x / T);
          const pr = this.propMap.get(key);
          if (pr && b.friendly) { this.damageProp(pr, b.dmg > 12 ? 2 : 1); }
          else if (pr && !b.friendly && pr.kind !== 'pillar') { this.damageProp(pr, 1); }
          if (b.bounce > 0 && !(pr && pr.kind !== 'pillar')) {
            b.bounce--;
            const bx = this.blockedAt(b.x, py); const by = this.blockedAt(px, b.y);
            if (bx && !by) b.vx *= -1; else if (by && !bx) b.vy *= -1; else { b.vx *= -1; b.vy *= -1; }
            b.x = px; b.y = py;
            this.pfx(b.x, b.y, 2, '#fff', 40, 0.15, 1);
            sfx('click', 0.3);
          } else {
            if (b.blast) this.blastBullet(b);
            else this.pfx(b.x, b.y, 3, b.friendly ? '#ffe9a0' : '#ff8a8a', 40, 0.2, 1, 0, true);
            b.life = 0;
          }
          break;
        }
        if (b.friendly) {
          for (const e of this.enemies) {
            if (e.dead || e.spawn > 0 || e.invuln) continue;
            if (b.hits.includes(e.id)) continue;
            const dx = e.x - b.x; const dy = e.y - b.y;
            const rr = e.r + b.r;
            if (dx * dx + dy * dy < rr * rr) {
              if (b.pull) continue;
              b.hits.push(e.id);
              const k = Math.hypot(b.vx, b.vy) || 1;
              if (b.blast && b.style !== 'void') {
                this.damageEnemy(e, b.dmg * 0.4, { crit: b.crit, kx: b.vx / k, ky: b.vy / k, knock: 0, burn: b.burn, slow: b.slow });
                this.blastBullet(b); b.life = 0; break;
              }
              this.damageEnemy(e, b.dmg, { crit: b.crit, kx: b.vx / k, ky: b.vy / k, knock: b.knock, burn: b.burn, slow: b.slow });
              if (b.style === 'ice') this.pfx(b.x, b.y, 5, '#bdf2ff', 60, 0.3, 1);
              if (b.pierce > 0) b.pierce--;
              else { b.life = 0; break; }
            }
          }
          if (b.life <= 0) break;
        } else {
          // enemy shot: stops at the first wall between it and the player (no damage through walls)
          if (!p.dash && p.invuln <= 0) {
            const dx = p.x - b.x; const dy = p.y - b.y; const rr = 3.5 + b.r;
            if (dx * dx + dy * dy < rr * rr) {
              if (this.shotReaches(b.x, b.y)) this.hurtPlayer(Math.max(1, Math.round(b.dmg)), b.x - b.vx * 0.01, b.y - b.vy * 0.01);
              b.life = 0; break;
            }
          } else if (p.invuln > 0 && !p.dash) { /* pass through during i-frames */ }
        }
      }
      if (b.life <= 0 && (b.blast && (b.fuse || b.style === 'void' || b.maxLife - b.life > 0.01)) && !b.hits.includes(-1)) {
        if (b.blast && !b.hits.includes(-2)) { b.hits.push(-2); this.blastBullet(b); }
      }
      if (b.friendly && sp > 320 && Math.random() < 0.7) {
        this.parts.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.18, max: 0.18, color: b.style === 'sniper' ? '#6af0ff' : '#ffe9a0', size: 1, grav: 0, fric: 1, glow: true });
      }
      if (b.style === 'fire' && Math.random() < 0.5) this.parts.push({ x: b.x, y: b.y, vx: rnd(-10, 10), vy: rnd(-20, -5), life: 0.25, max: 0.25, color: Math.random() < 0.5 ? '#ff7a2a' : '#ffd23f', size: 2, grav: 0, fric: 2, glow: true });
      else if (b.style === 'rocket' && Math.random() < 0.8) this.parts.push({ x: b.x - Math.cos(b.ang) * 6, y: b.y - Math.sin(b.ang) * 6, vx: rnd(-10, 10), vy: rnd(-10, 10), life: 0.35, max: 0.35, color: Math.random() < 0.5 ? '#ffb040' : '#8a8a8a', size: 2, grav: 0, fric: 2 });
      else if ((b.style === 'orb' || b.style === 'fireball') && Math.random() < 0.5) this.parts.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.25, max: 0.25, color: b.style === 'orb' ? '#c07cff' : '#ff9a3c', size: 2, grav: 0, fric: 1, glow: true });
    }
    this.bullets = this.bullets.filter((b) => b.life > 0);
  }

  blastBullet(b: Bullet) {
    if (b.hits.includes(-2)) return;
    b.hits.push(-2);
    this.explode(b.x, b.y, b.blast, b.dmg * (b.style === 'void' ? 6 : 1), true, b.burn, 0);
  }
}

export { HEROES, WEAPON_BY_ID };
