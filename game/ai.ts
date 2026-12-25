import type { Game } from './engine';
import type { Enemy } from './types';
import { T } from './sprites';
import { sfx } from './audio';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

function chase(e: Enemy, g: Game, speed: number, off = 0) {
  const a = e.aim + off;
  e.mx = Math.cos(a) * speed; e.my = Math.sin(a) * speed;
  void g;
}

export function runAI(g: Game, e: Enemy, dt: number, spd: number) {
  const p = g.player;
  const dist = Math.hypot(p.x - e.x, p.y - e.y);
  const sp = e.def.speed * spd * (e.elite ? 1.15 : 1);
  const los = () => g.los(e.x, e.y - 2, p.x, p.y - 2);
  e.stT -= dt; e.cd -= dt; e.cd2 -= dt;

  switch (e.def.ai) {
    case 'chaser': {
      if (e.st === 'windup') {
        e.warn = 0.1;
        if (e.stT <= 0) { e.st = 'lunge'; e.stT = 0.28; e.n = e.aim; sfx('swing', 0.5); }
      } else if (e.st === 'lunge') {
        e.mx = Math.cos(e.n) * sp * 3.6; e.my = Math.sin(e.n) * sp * 3.6;
        if (e.stT <= 0) { e.st = 'rest'; e.stT = 0.6; }
      } else if (e.st === 'rest') {
        if (e.stT <= 0) e.st = 'idle';
      } else {
        chase(e, g, sp);
        if (dist < 44 && e.cd <= 0) { e.st = 'windup'; e.stT = 0.38; e.cd = 2.2; }
      }
      break;
    }
    case 'archer': {
      const shootDelay = e.elite ? 1.4 : 2;
      if (e.st === 'aim') {
        e.warn = 0.1;
        if (e.stT <= 0) {
          sfx('bow', 0.5);
          if (e.elite) for (let i = -1; i <= 1; i++) g.eshoot(e, e.aim + i * 0.22, 135, 'earrow');
          else g.eshoot(e, e.aim, 135, 'earrow');
          e.st = 'idle'; e.cd = shootDelay + Math.random() * 0.6;
        }
      } else {
        // плавный переход без дрожания на границах 80 и 140
        const k = Math.min(1, Math.max(0, (140 - dist) / 60));
        chase(e, g, dist > 140 ? sp : sp * 0.7, (e.id % 2 ? 1 : -1) * Math.PI * k);
        if (e.cd <= 0 && dist < 200 && los()) { e.st = 'aim'; e.stT = 0.45; }
      }
      break;
    }
    case 'slime': {
      if (e.st === 'hop') {
        chase(e, g, sp * 2.3);
        e.squash = 1;
        if (e.stT <= 0) { e.st = 'wait'; e.stT = 0.45 + Math.random() * 0.3; }
      } else {
        e.squash = 0;
        if (e.stT <= 0) { e.st = 'hop'; e.stT = 0.38; }
      }
      break;
    }
    case 'bat': {
      const wob = Math.sin(e.t * 5 + e.seed) * 1.1;
      if (e.st === 'retreat') {
        chase(e, g, sp, Math.PI + wob * 0.5);
        if (e.stT <= 0) e.st = 'idle';
      } else {
        chase(e, g, sp, wob);
        if (dist < 14 && e.contactCd > 0.5) { e.st = 'retreat'; e.stT = 0.8; }
      }
      break;
    }
    case 'skeleton': {
      if (e.st === 'aim') {
        e.warn = 0.1;
        if (e.stT <= 0) {
          sfx('shoot2', 0.5);
          const n = e.elite ? 5 : 3;
          for (let i = 0; i < n; i++) g.eshoot(e, e.aim + (i - (n - 1) / 2) * 0.2, 110, 'bone');
          e.st = 'idle'; e.cd = 2 + Math.random() * 0.6;
        }
      } else {
        // плавный переход: далеко — прямо к игроку, ближе 120 — обход по дуге, ближе 70 — отступ.
        // Резкого переключения нет, иначе враг дрожит на границе и застревает
        const k = Math.min(1, Math.max(0, (120 - dist) / 50));
        chase(e, g, dist > 120 ? sp : sp * 0.6, (e.id % 2 ? 1 : -1) * Math.PI * k);
        if (e.cd <= 0 && los()) { e.st = 'aim'; e.stT = 0.5; }
      }
      break;
    }
    case 'bomber': {
      if (e.st === 'fuse') {
        e.warn = 0.1;
        if (e.stT <= 0) { e.dead = false; g.explode(e.x, e.y, 36, 0, false, 0, 2); g.killEnemy(e, true); e.dead = true; }
      } else {
        chase(e, g, sp);
        if (dist < 28) { e.st = 'fuse'; e.stT = 0.7; sfx('click'); }
      }
      break;
    }
    case 'boar': {
      if (e.st === 'aim') {
        e.warn = 0.1;
        e.n = e.aim;
        if (e.stT <= 0) { e.st = 'charge'; e.stT = 1.1; sfx('swing', 0.6); }
      } else if (e.st === 'charge') {
        e.mx = Math.cos(e.n) * 210 * spd; e.my = Math.sin(e.n) * 210 * spd;
        const ex = e.x; const ey = e.y;
        const nx = ex + Math.cos(e.n) * 6; const ny = ey + Math.sin(e.n) * 6;
        if (g.blockedAt(nx, ny) || e.stT <= 0) {
          e.st = 'stun'; e.stT = 1.0; g.shake(2); g.pfx(e.x, e.y, 8, '#cfc7b0', 60, 0.4, 2);
        }
        if (Math.random() < 0.6) g.parts.push({ x: e.x, y: e.y + 4, vx: rnd(-10, 10), vy: rnd(-10, 0), life: 0.3, max: 0.3, color: '#cfc7b0', size: 2, grav: 0, fric: 2 });
      } else if (e.st === 'stun') {
        if (e.stT <= 0) { e.st = 'idle'; e.cd = 1.2; }
      } else {
        chase(e, g, sp * 0.8);
        if (e.cd <= 0 && dist < 170 && dist > 40 && los()) {
          e.st = 'aim'; e.stT = 0.7;
          g.fxs.push({ type: 'warnline', x: e.x, y: e.y, ang: e.aim, len: 150, t: 0, max: 0.7 });
        }
      }
      break;
    }
    case 'mage': {
      if (e.st === 'fade') {
        e.alpha = Math.max(0, e.stT / 0.35);
        e.invuln = true;
        if (e.stT <= 0) {
          const r = g.level.rooms[e.room];
          for (let i = 0; i < 20; i++) {
            const a = Math.random() * TAU; const d = rnd(70, 120);
            const x = p.x + Math.cos(a) * d; const y = p.y + Math.sin(a) * d;
            if (!g.boxBlocked(x, y, 6) && x > r.x * T + 20 && x < (r.x + r.w) * T - 20 && y > r.y * T + 20 && y < (r.y + r.h) * T - 20) { e.x = x; e.y = y; break; }
          }
          e.st = 'cast'; e.stT = 0.55; g.pfx(e.x, e.y, 10, '#d24a68', 60, 0.4, 2, 0, true);
        }
      } else if (e.st === 'cast') {
        e.alpha = Math.min(1, 1 - e.stT / 0.55 + 0.3);
        e.invuln = false;
        e.warn = 0.1;
        if (e.stT <= 0) {
          sfx('magic', 0.6);
          if (Math.random() < 0.5) g.ring(e, e.elite ? 14 : 10, 85, 'eorb', Math.random() * TAU);
          else for (let i = -2; i <= 2; i++) g.eshoot(e, e.aim + i * 0.18, 115, 'eorb');
          e.alpha = 1; e.st = 'idle'; e.cd = 2.4;
        }
      } else {
        e.alpha = 1;
        if (dist < 90) chase(e, g, sp, Math.PI);
        if (e.cd <= 0) { e.st = 'fade'; e.stT = 0.35; }
      }
      break;
    }
    case 'turret': {
      if (e.st === 'burst') {
        if (e.cd2 <= 0) {
          g.eshoot(e, e.aim, 120, 'eorb');
          sfx('shoot2', 0.4);
          e.n--; e.cd2 = 0.16;
          if (e.n <= 0) { e.st = 'idle'; e.cd = e.elite ? 1.6 : 2.4; }
        }
      } else if (e.cd <= 0 && los()) { e.st = 'burst'; e.n = e.elite ? 5 : 3; e.cd2 = 0.3; e.warn = 0.3; }
      break;
    }
    case 'ogre': {
      if (e.st === 'slam') {
        e.warn = 0.1;
        if (e.stT <= 0) {
          g.ring(e, 16, 80, 'eorb', Math.random() * TAU);
          g.shake(4); sfx('slam', 0.8);
          g.fxs.push({ type: 'ring', x: e.x, y: e.y, r0: 4, r1: 40, t: 0, max: 0.3, color: '#ffffff' });
          e.st = 'idle'; e.cd = 3.2;
        }
      } else {
        chase(e, g, sp);
        if (e.cd <= 0 && dist < 120) { e.st = 'slam'; e.stT = 0.8; }
      }
      break;
    }
    case 'slimeKing': bossSlime(g, e, dt, dist, sp); break;
    case 'lich': bossLich(g, e, dt, dist, sp); break;
    case 'finalBoss': bossFinal(g, e, dt, dist, sp); break;
    case 'boneKing': bossBone(g, e, dt, dist, sp); break;
    case 'ogreTyrant': bossCharge(g, e, dt, dist, sp); break;
  }
}

// ----------------------------------------------------------------------------
function bossSlime(g: Game, e: Enemy, dt: number, dist: number, sp: number) {
  const p = g.player;
  const rage = e.hp < e.maxHp * 0.5;
  e.z = 0;
  switch (e.st) {
    case 'idle':
      e.squash = 0;
      e.mx = Math.cos(e.aim) * sp; e.my = Math.sin(e.aim) * sp;
      if (e.stT <= 0) {
        const seq = rage ? ['jump', 'spray', 'jump', 'summon', 'spray'] : ['jump', 'spray', 'jump', 'summon'];
        const next = seq[e.n % seq.length]; e.n++;
        e.st = next === 'jump' ? 'jwind' : next; e.stT = next === 'jump' ? 0.6 : next === 'spray' ? 1.5 : 0.9;
        e.cd2 = 0;
        if (next === 'summon') { e.warn = 0.9; sfx('spawn'); }
      }
      break;
    case 'jwind':
      e.squash = 1; e.warn = 0.1;
      if (e.stT <= 0) { e.st = 'jump'; e.stT = 0.75; e.tx = p.x; e.ty = p.y; e.vx = (p.x - e.x) / 0.75; e.vy = (p.y - e.y) / 0.75; sfx('swing', 0.6); }
      break;
    case 'jump': {
      const prog = 1 - e.stT / 0.75;
      e.z = Math.sin(Math.min(1, prog) * Math.PI) * 26;
      e.mx = e.vx; e.my = e.vy; e.vx = e.vx; // keep velocity (applied as knock vel); damp handled below
      e.vx = 0; e.vy = 0;
      e.mx = (e.tx - e.x) / Math.max(0.05, e.stT); e.my = (e.ty - e.y) / Math.max(0.05, e.stT);
      if (e.stT <= 0) {
        e.z = 0;
        g.shake(7); sfx('slam');
        g.ring(e, rage ? 22 : 16, 72, 'eslime', Math.random() * TAU);
        g.fxs.push({ type: 'ring', x: e.x, y: e.y, r0: 6, r1: 56, t: 0, max: 0.35, color: '#bdf9bf' });
        g.pfx(e.x, e.y, 24, '#5fd36b', 120, 0.6, 2, 100);
        if (Math.hypot(p.x - e.x, p.y - e.y) < e.r + 6) g.hurtPlayer(2, e.x, e.y);
        e.st = 'idle'; e.stT = 0.9;
      }
      break;
    }
    case 'spray':
      e.warn = 0.05;
      if (e.cd2 <= 0 && e.stT > 0.1) {
        e.cd2 = 0.45;
        const n = rage ? 11 : 8;
        for (let i = 0; i < n; i++) g.eshoot(e, e.aim + (i - (n - 1) / 2) * 0.17, 100, 'eslime', 1, 3);
        sfx('shoot3', 0.6);
      }
      if (e.stT <= 0) { e.st = 'idle'; e.stT = 0.8; }
      break;
    case 'summon':
      if (e.stT <= 0) {
        const room = g.level.rooms[e.room];
        const alive = g.enemies.filter((x) => !x.dead && x.def.id === 'slimeS').length;
        if (alive < 6) {
          for (let i = 0; i < 3; i++) {
            const pos = g.freeSpot(room, 40, 3);
            const c = g.spawnEnemy('slimeS', pos.x, pos.y, e.room); c.spawn = 0.6;
          }
        }
        e.st = 'idle'; e.stT = 1;
      }
      break;
  }
  void dist; void dt;
}

// Костяной король: не телепортируется, а парит и бьёт костяными шипами из-под земли.
// Сначала под игроком появляются три метки-круга, через ~1 с из каждой вырастает шип.
function boneSpikeSpots(g: Game, e: Enemy, rage: boolean) {
  // запоминаем точку, куда целится король, и рисуем три сжимающихся круга-предупреждения
  e.tx = g.player.x; e.ty = g.player.y;
  for (const [ox, oy] of BONE_SPOTS) {
    g.fxs.push({ type: 'ring', x: e.tx + ox, y: e.ty + oy, r0: 16, r1: 3, t: 0, max: rage ? 0.7 : 0.95, color: '#f0ebdc' });
  }
}
const BONE_SPOTS: [number, number][] = [[0, 0], [-22, 8], [22, -8]];

function bossBone(g: Game, e: Enemy, dt: number, dist: number, sp: number) {
  const rage = e.hp < e.maxHp * 0.5;
  e.z = 6 + Math.sin(e.t * 2) * 3;
  switch (e.st) {
    case 'idle':
      e.alpha = 1; e.invuln = false;
      // держится на расстоянии и медленно кружит
      if (dist < 80) { e.mx = -Math.cos(e.aim) * sp; e.my = -Math.sin(e.aim) * sp; }
      else if (dist > 130) { e.mx = Math.cos(e.aim) * sp; e.my = Math.sin(e.aim) * sp; }
      else { e.mx = -Math.sin(e.aim) * sp * 0.6; e.my = Math.cos(e.aim) * sp * 0.6; }
      if (e.stT <= 0) {
        e.n = 0; e.st = 'mark'; e.stT = rage ? 0.7 : 0.95;
        boneSpikeSpots(g, e, rage); sfx('spawn', 0.6);
      }
      break;
    case 'mark':
      e.mx = 0; e.my = 0; e.warn = 0.2;
      if (e.stT <= 0) {
        // шипы: у каждой метки — снаряд, который бьёт в этом месте
        for (const [ox, oy] of BONE_SPOTS) {
          g.mkBullet({ x: e.tx + ox, y: e.ty + oy, vx: 0, vy: 0, friendly: false, style: 'bone', dmg: 2, r: 9, life: 0.22, knock: 0 });
          g.pfx(e.tx + ox, e.ty + oy, 8, '#f0ebdc', 70, 0.4, 1, -30);
        }
        g.shake(3); sfx('thump', 0.6);
        e.n++;
        if (e.n >= (rage ? 3 : 2)) { e.st = 'idle'; e.stT = 1.3; }
        else { boneSpikeSpots(g, e, rage); e.stT = rage ? 0.7 : 0.95; }
      }
      break;
  }
}

// Огр-тиран: замахивается, мчится по прямой. Врезавшись в стену, оглушён и уязвим.
function bossCharge(g: Game, e: Enemy, dt: number, dist: number, sp: number) {
  switch (e.st) {
    case 'idle':
      e.alpha = 1; e.invuln = false;
      chase(e, g, sp * 0.9);
      if (e.cd <= 0 && dist < 240) { e.st = 'wind'; e.stT = 0.9; e.warn = 0.3; }
      break;
    case 'wind':
      // замах: стоит и подрагивает, направление берётся в начале рывка
      e.mx = 0; e.my = 0; e.warn = 0.25;
      if (e.stT <= 0) {
        e.st = 'charge'; e.stT = 0.8;
        e.tx = Math.cos(e.aim); e.ty = Math.sin(e.aim);
        g.shake(4); sfx('slam', 0.7);
      }
      break;
    case 'charge': {
      e.mx = e.tx * 430; e.my = e.ty * 430; e.warn = 0;
      if (g.boxBlocked(e.x + e.tx * 14, e.y + e.ty * 14, 7)) {
        // врезался в стену: удар по полу, веер осколков и оглушение
        e.st = 'stun'; e.stT = 1.6; e.mx = 0; e.my = 0;
        g.ring(e, 10, 90, 'eorb', Math.random() * TAU);
        g.shake(8); sfx('explode', 0.6);
        g.fxs.push({ type: 'ring', x: e.x, y: e.y, r0: 4, r1: 46, t: 0, max: 0.35, color: '#ffc83d' });
      } else if (e.stT <= 0) { e.st = 'idle'; e.cd = 2.2; }
      break;
    }
    case 'stun':
      e.mx = 0; e.my = 0; e.warn = 0.4; e.invuln = false;
      if (e.stT <= 0) { e.st = 'idle'; e.cd = 2.4; e.warn = 0; }
      break;
  }
}

// Финальный босс, три фазы по здоровью: выше 66% — фаза 1, выше 33% — фаза 2, ниже — фаза 3.
// Собственные атаки (ни одна не взята у других боссов):
//  - пепельная стена: два расходящихся кольца пепла с проходом, через который нужно пролезть;
//  - огненный разлом: линия огненных столбов от босса к игроку, вырастают по очереди;
//  - метеоры: метки на полу и взрывы; после взрыва остаётся огненное кольцо, которое жжёт при касании.
// названия фаз финального босса (баннер при смене фазы)
export const FINAL_PHASE_NAMES = ['Пепельный страж', 'Огненный прилив', 'Последнее пламя'];

const FINAL_SEQ: Record<number, string[]> = {
  1: ['wall', 'fissure'],
  2: ['meteor', 'wall', 'fissure'],
  3: ['meteor', 'fissure', 'wall', 'fissure'],
};
const FINAL_TIME: Record<string, number> = { wall: 1.6, fissure: 2.4, meteor: 3.0 };
// длительность кат-сцены смены фазы, с
const PHASE_CUT = 1.8;

// удар отложенной метки: метеор — взрыв и огненное кольцо, столб — узкий огненный всплеск
function finalImpact(g: Game, e: Enemy, m: { x: number; y: number; kind: string }) {
  if (m.kind === 'meteor') {
    g.ring({ x: m.x, y: m.y } as Enemy, e.phase === 3 ? 14 : 10, 75, 'fireball', Math.random() * TAU);
    g.fxs.push({ type: 'blast', x: m.x, y: m.y, r: 34, t: 0, max: 0.4 });
    g.fireRings.push({ x: m.x, y: m.y, t: 6, cd: 0 });
    g.shake(4); sfx('explode', 0.5);
    if (Math.hypot(g.player.x - m.x, g.player.y - m.y) < 26) g.hurtPlayer(e.def.contact, m.x, m.y);
  } else {
    g.pfx(m.x, m.y, 10, '#ffb040', 90, 0.35, 2, -60, true);
    g.fxs.push({ type: 'blast', x: m.x, y: m.y, r: 18, t: 0, max: 0.25 });
    sfx('thump', 0.4);
    if (Math.hypot(g.player.x - m.x, g.player.y - m.y) < 16) g.hurtPlayer(e.def.contact, m.x, m.y);
  }
}

// пепельная стена: кольцо снарядов с одним проходом; проход случайный, но у игрока
function ashWall(g: Game, e: Enemy, gap: number) {
  const n = 22;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    let d = Math.abs(a - gap) % TAU; if (d > Math.PI) d = TAU - d;
    if (d > 0.36) g.eshoot(e, a, 62, 'ash');
  }
  sfx('shoot2', 0.5);
}

// охрана финального босса: при смене фазы рядом появляются огры с удвоенным здоровьем (не больше 4 живых)
function finalGuards(g: Game, e: Enemy, n: number) {
  const room = g.level.rooms[e.room];
  if (!room) return;
  const alive = g.enemies.filter((x) => !x.dead && x.room === e.room && x.def.id === 'ogre').length;
  const k = Math.min(n, Math.max(0, 4 - alive));
  for (let i = 0; i < k; i++) {
    let pos: { x: number; y: number } | null = null;
    for (let t = 0; t < 14 && !pos; t++) {
      const a = (i / Math.max(1, k)) * TAU + t * 0.7 + Math.random() * 0.3;
      const x = e.x + Math.cos(a) * 64; const y = e.y + Math.sin(a) * 64;
      if (!g.boxBlocked(x, y, 8) && g.roomAt(x, y) === room) pos = { x, y };
    }
    if (!pos) pos = g.freeSpot(room, 0, 3);
    const o = g.spawnEnemy('ogre', pos.x, pos.y, e.room);
    o.spawn = 0.8; o.hp *= 2; o.maxHp *= 2;
    g.pfx(pos.x, pos.y, 10, '#ff7a2a', 70, 0.4, 2, 0, true);
  }
}

function bossFinal(g: Game, e: Enemy, dt: number, dist: number, sp: number) {
  const frac = e.hp / e.maxHp;
  const phase = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
  const ang = Math.atan2(g.player.y - e.y, g.player.x - e.x);
  e.z = 6 + Math.sin(e.t * 2) * 3;

  // отложенные удары: считаем время и бьём по расписанию
  for (let i = e.pend.length - 1; i >= 0; i--) {
    const m = e.pend[i];
    m.t -= dt;
    if (m.t <= 0) { finalImpact(g, e, m); e.pend.splice(i, 1); }
  }

  // переход между фазами: короткая неуязвимость и рёв
  if (phase !== e.phase && e.st !== 'phase') {
    e.phase = phase; e.st = 'phase'; e.stT = PHASE_CUT; e.mx = 0; e.my = 0;
    if (e.shownPhase === undefined) e.shownPhase = phase - 1;
    // кат-сцена: полосы, замедление на ударе, вспышка и кольцо; облик меняется в середине
    g.cut = { t: PHASE_CUT, total: PHASE_CUT };
    g.hitstop = Math.max(g.hitstop, 0.25);
    e.flash = 0.35;
    g.fxs.push({ type: 'ring', x: e.x, y: e.y, r0: 8, r1: 120, t: 0, max: 0.7, color: '#ff7a2a' });
    g.banner = { text: FINAL_PHASE_NAMES[phase - 1].toUpperCase(), sub: `Фаза ${phase} из 3`, t: 2.6 };
    finalGuards(g, e, phase === 3 ? 3 : 2);
    g.shake(14); sfx('boss'); g.pfx(e.x, e.y, 30, '#ff7a2a', 120, 0.6, 2, 0, true);
  }

  switch (e.st) {
    case 'phase': {
      e.invuln = true; e.warn = 0; e.mx = 0; e.my = 0; e.alpha = 1;
      // босс приподнимается и опускается за время кат-сцены
      const prog = Math.min(1, Math.max(0, 1 - e.stT / PHASE_CUT));
      e.z = 6 + 16 * Math.sin(Math.PI * prog);
      if (prog >= 0.5 && e.shownPhase !== e.phase) {
        e.shownPhase = e.phase; e.flash = 0.25; g.shake(10); sfx('boss', 0.8);
        g.fxs.push({ type: 'ring', x: e.x, y: e.y, r0: 6, r1: 90, t: 0, max: 0.45, color: '#fff4c0' });
        g.pfx(e.x, e.y, 24, '#ffb040', 110, 0.5, 2, 0, true);
      }
      if (e.stT <= 0) { e.invuln = false; e.warn = 0; e.st = 'idle'; e.stT = 0.6; e.n = 0; }
      break;
    }
      break;

    case 'idle':
      e.invuln = false; e.alpha = 1; e.warn = 0;
      if (dist < 110) { e.mx = -Math.cos(ang) * sp; e.my = -Math.sin(ang) * sp; }
      else if (dist > 170) { e.mx = Math.cos(ang) * sp; e.my = Math.sin(ang) * sp; }
      else { e.mx = -Math.sin(ang) * sp * 0.6; e.my = Math.cos(ang) * sp * 0.6; }
      if (e.stT <= 0) {
        const seq = FINAL_SEQ[e.phase];
        const next = seq[e.n % seq.length]; e.n++;
        e.tx = 0; e.warn = 0.4; e.mx = 0; e.my = 0; // tx — счётчик колец пепельной стены
        e.st = next; e.stT = FINAL_TIME[next];
        if (next === 'meteor') {
          // метки под игроком, каждая взрывается в своё время
          const times = [0.9, 1.6, 2.3];
          for (let k = 0; k < (e.phase === 3 ? 3 : 2); k++) {
            const x = g.player.x + (Math.random() - 0.5) * 50;
            const y = g.player.y + (Math.random() - 0.5) * 50;
            e.pend.push({ x, y, t: times[k], max: times[k], kind: 'meteor' });
            g.fxs.push({ type: 'ring', x, y, r0: 34, r1: 4, t: 0, max: times[k], color: '#ff7a2a' });
          }
        }
        if (next === 'fissure') {
          // линия столбов от босса к игроку и дальше; каждый вырастает по очереди
          const reach = dist + 40;
          let k = 0;
          for (let d = 30; d <= reach && k < 6; d += 26, k++) {
            const x = e.x + Math.cos(ang) * d; const y = e.y + Math.sin(ang) * d;
            const t = 0.9 + k * 0.12;
            e.pend.push({ x, y, t, kind: 'spike' });
            g.fxs.push({ type: 'ring', x, y, r0: 14, r1: 3, t: 0, max: t, color: '#ff5a1a' });
          }
        }
      }
      break;

    case 'wall':
      // два кольца пепла: первое и второе с новым проходом, каждый раз у игрока
      e.mx = 0; e.my = 0; e.warn = e.stT < 0.5 ? 0.6 : 0.2;
      if (e.tx === 0 && e.stT < 1.4) { e.tx = 1; ashWall(g, e, ang + (Math.random() - 0.5) * 0.9); }
      else if (e.tx === 1 && e.stT < 0.6) { e.tx = 2; ashWall(g, e, ang + (Math.random() - 0.5) * 0.9); }
      if (e.stT <= 0) { e.st = 'idle'; e.stT = 0.8; }
      break;

    case 'fissure':
      e.mx = 0; e.my = 0; e.warn = 0;
      if (e.stT <= 0) { e.st = 'idle'; e.stT = 0.8; }
      break;

    case 'meteor':
      e.mx = 0; e.my = 0; e.warn = 0;
      if (e.stT <= 0 && e.pend.length === 0) { e.st = 'idle'; e.stT = 0.8; }
      else if (e.stT <= 0) e.stT = 0.2; // ждём, пока упадут последние метеоры
      break;
  }
}

function bossLich(g: Game, e: Enemy, dt: number, dist: number, sp: number) {
  const rage = e.hp < e.maxHp * 0.5;
  e.z = 6 + Math.sin(e.t * 2) * 3;
  switch (e.st) {
    case 'idle':
      e.alpha = 1; e.invuln = false;
      if (dist < 90) { e.mx = -Math.cos(e.aim) * sp; e.my = -Math.sin(e.aim) * sp; }
      else if (dist > 150) { e.mx = Math.cos(e.aim) * sp; e.my = Math.sin(e.aim) * sp; }
      if (e.stT <= 0) {
        const seq = ['volley', 'spiral', 'summon', 'rings'];
        const next = seq[e.n % seq.length]; e.n++;
        e.st = next;
        e.stT = next === 'volley' ? 2 : next === 'spiral' ? 2.6 : next === 'summon' ? 1.0 : 2.0;
        e.cd2 = 0.2; e.tx = 0;
        e.warn = 0.4;
      }
      break;
    case 'volley':
      if (e.cd2 <= 0 && e.stT > 0.2) {
        e.cd2 = 0.55;
        const n = rage ? 9 : 7;
        for (let i = 0; i < n; i++) g.eshoot(e, e.aim + (i - (n - 1) / 2) * 0.2, 120, 'eorb');
        sfx('magic', 0.6);
      }
      if (e.stT <= 0) { e.st = 'fade'; e.stT = 0.4; }
      break;
    case 'spiral':
      if (e.cd2 <= 0) {
        e.cd2 = rage ? 0.07 : 0.1; e.tx += 0.33;
        for (let k = 0; k < (rage ? 3 : 2); k++) g.eshoot(e, e.tx + k * (TAU / (rage ? 3 : 2)), 92, 'eorb');
        sfx('shoot2', 0.25);
      }
      if (e.stT <= 0) { e.st = 'fade'; e.stT = 0.4; }
      break;
    case 'summon':
      if (e.stT <= 0) {
        const room = g.level.rooms[e.room];
        if (g.enemies.filter((x) => !x.dead && x.def.id === 'skeleton').length < 4) {
          for (let i = 0; i < 2; i++) {
            const pos = g.freeSpot(room, 50, 3);
            const c = g.spawnEnemy('skeleton', pos.x, pos.y, e.room); c.spawn = 0.8;
          }
        }
        sfx('spawn');
        e.st = 'fade'; e.stT = 0.4;
      }
      break;
    case 'rings':
      if (e.cd2 <= 0 && e.stT > 0.2) {
        e.cd2 = 0.55; e.tx += 0.17;
        g.ring(e, rage ? 24 : 18, 88, 'eorb', e.tx);
        sfx('thump', 0.5);
      }
      if (e.stT <= 0) { e.st = 'fade'; e.stT = 0.4; }
      break;
    case 'fade': {
      e.alpha = Math.max(0, e.stT / 0.4); e.invuln = true;
      if (e.stT <= 0) {
        const room = g.level.rooms[e.room];
        const pos = g.freeSpot(room, 70, 3);
        e.x = pos.x; e.y = pos.y;
        g.pfx(e.x, e.y, 14, '#8a66d8', 80, 0.5, 2, 0, true);
        e.st = 'appear'; e.stT = 0.4;
      }
      break;
    }
    case 'appear':
      e.alpha = Math.min(1, 1 - e.stT / 0.4);
      if (e.stT <= 0) { e.st = 'idle'; e.stT = 0.7; e.invuln = false; e.alpha = 1; }
      break;
  }
  void dt;
}
