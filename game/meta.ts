// Мета-прогресс между походами: кошелёк, купленные бойцы и оружие, квесты NPC.
// Всё хранится в localStorage. Логика — чистые функции, их проверяют тесты.
import { HEROES } from './heroes';
import { WEAPON_BY_ID } from './weapons';
import { COMPANION_BY_ID } from './companions';
import { COSMETIC_BY_ID, COSMETICS, type Cosmetic } from './cosmetics';
import type { HeroDef, Rarity } from './types';
import { CHEST_POOL, CHEST_PRICE, RARITY_BY_ID, rollChestHero } from './rarity';
import { t } from './i18n';
import { WHEEL_PRIZES, type WheelPrize, prizeLabel, rollWheel, wheelReadyIn, formatWait } from './wheel';

export const META_KEY = 'ember_meta_v1';

export interface Totals {
  coinsEarned: number;             // монеты, заработанные за все походы
  runs: number;                    // сколько походов начато
  wins: number;                    // сколько раз прошли все этажи
  bestFloor: number;               // лучший этаж
  killsBy: Record<string, number>; // убийства по типам врагов
}

export interface Meta {
  wallet: number;                  // монеты 🪙 — оружие и бойцы
  gems: number;                    // кристаллы 💎 — компаньоны (отдельная валюта)
  sparks: number;                  // искры 🔶 — косметика (тестовая валюта, за деньги не продаётся)
  cosmetics: string[];             // купленная косметика
  companions: string[];            // купленные компаньоны
  heroes: string[];                // бойцы, которых можно выбрать (бесплатные + купленные)
  weapons: string[];               // купленное оружие для второго слота
  claimed: string[];               // id квестов, награда которых уже забрана
  loadout: { hero: string; weapon: string | null; companion: string | null; trail: string | null; tracer: string | null };
  totals: Totals;
  wheelAt: number;                 // время последнего бесплатного вращения колеса (мс), 0 — ещё не крутили
}

// цены оружия, бойцы — поле price в heroes.ts
export const WEAPON_PRICES: Record<string, number> = {
  shuriken: 90, flail: 120, harpoon: 180, firebow: 240, icesword: 380, lavahammer: 700,
};

export type NpcId = 'elder' | 'merchant';
export interface Quest {
  id: string; npc: NpcId; title: string; desc: string; goal: number; reward: number; gems?: number;
  progress: (t: Totals) => number;
}

const kills = (t: Totals) => Object.values(t.killsBy).reduce((a, b) => a + b, 0);
const of = (t: Totals, ...ids: string[]) => ids.reduce((a, id) => a + (t.killsBy[id] || 0), 0);

export const NPCS: { id: NpcId; name: string; role: string; greet: string }[] = [
  { id: 'elder', name: 'Старейшина Орм', role: 'Квесты', greet: 'Глубины ждут тех, кто докажет силу. Выполняй поручения — и получишь награду.' },
  { id: 'merchant', name: 'Торговка Ива', role: 'Магазин', greet: 'Монеты в кошельке — это сила. Бойцы и оружие — к твоим услугам.' },
];

export const QUESTS: Quest[] = [
  { id: 'kill10', npc: 'elder', title: 'Первая кровь', desc: 'Убить 10 врагов', goal: 10, reward: 50, progress: kills },
  { id: 'runs5', npc: 'elder', title: 'Упорство', desc: 'Начать 5 походов', goal: 5, reward: 80, progress: (t) => t.runs },
  { id: 'goblins40', npc: 'elder', title: 'Гоблиноборец', desc: 'Убить 40 гоблинов и лучников', goal: 40, reward: 120, progress: (t) => of(t, 'goblin', 'archer') },
  { id: 'floor4', npc: 'elder', title: 'Глубже', desc: 'Дойти до 4 этажа', goal: 4, reward: 150, progress: (t) => t.bestFloor },
  { id: 'slimeking', npc: 'elder', title: 'Король слизней', desc: 'Победить Короля слизней', goal: 1, reward: 200, progress: (t) => of(t, 'slimeKing') },
  { id: 'win', npc: 'elder', title: 'Конец пути', desc: 'Пройти все этажи Глубин', goal: 1, reward: 400, gems: 10, progress: (t) => t.wins },
  { id: 'coins500', npc: 'merchant', title: 'Казна', desc: 'Заработать 500 монет всего', goal: 500, reward: 100, progress: (t) => t.coinsEarned },
  { id: 'bosses3', npc: 'merchant', title: 'Охотник на боссов', desc: 'Победить боссов 3 раза', goal: 3, reward: 150, gems: 3, progress: (t) => of(t, 'slimeKing', 'lich', 'boneKing', 'ogreTyrant') },
];

const knownHeroes = () => HEROES.map((h) => h.id);
const knownWeapons = () => Object.keys(WEAPON_PRICES);

export function heroDef(id: string): HeroDef | undefined { return HEROES.find((h) => h.id === id); }
export function heroPrice(id: string): number { return heroDef(id)?.price ?? 0; }
export function weaponPrice(id: string): number { return WEAPON_PRICES[id] ?? 0; }

export function defaultMeta(): Meta {
  return {
    wallet: 0,
    gems: 0,
    sparks: 0,
    cosmetics: [],
    companions: [],
    heroes: HEROES.filter((h) => h.source === 'free').map((h) => h.id),
    weapons: [],
    claimed: [],
    loadout: { hero: 'knight', weapon: null, companion: null, trail: null, tracer: null },
    totals: { coinsEarned: 0, runs: 0, wins: 0, bestFloor: 0, killsBy: {} },
    wheelAt: 0,
  };
}

const num = (v: unknown, def = 0) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : def);

// Чистим данные из localStorage: неизвестные id отбрасываем, числа приводим к разумным значениям.
export function sanitizeMeta(raw: unknown): Meta {
  const d = defaultMeta();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, any>;
  const strs = (v: unknown, allowed: string[]) => Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && allowed.includes(x)))] : [];
  const heroes = [...new Set([...d.heroes, ...strs(r.heroes, knownHeroes())])];
  const weapons = strs(r.weapons, knownWeapons());
  const lh = r.loadout?.hero;
  const hero = typeof lh === 'string' && heroes.includes(lh) ? lh : 'knight';
  const lw = r.loadout?.weapon;
  const weapon = typeof lw === 'string' && weapons.includes(lw) ? lw : null;
  const companions = strs(r.companions, Object.keys(COMPANION_BY_ID));
  const lc = r.loadout?.companion;
  const companion = typeof lc === 'string' && companions.includes(lc) ? lc : null;
  const cosmetics = strs(r.cosmetics, Object.keys(COSMETIC_BY_ID));
  const ownedKind = (kind: string, v: unknown) => {
    const c = typeof v === 'string' ? COSMETIC_BY_ID[v] : undefined;
    return c && c.kind === kind && cosmetics.includes(c.id) ? c.id : null;
  };
  const t = r.totals || {};
  const killsBy: Record<string, number> = {};
  if (t.killsBy && typeof t.killsBy === 'object') for (const [k, v] of Object.entries(t.killsBy)) killsBy[k] = num(v);
  return {
    wallet: num(r.wallet),
    gems: num(r.gems),
    sparks: num(r.sparks),
    cosmetics,
    companions,
    heroes,
    weapons,
    claimed: strs(r.claimed, QUESTS.map((q) => q.id)),
    loadout: { hero, weapon, companion, trail: ownedKind('trail', r.loadout?.trail), tracer: ownedKind('tracer', r.loadout?.tracer) },
    totals: {
      coinsEarned: num(t.coinsEarned), runs: num(t.runs), wins: num(t.wins), bestFloor: num(t.bestFloor), killsBy,
    },
    wheelAt: num(r.wheelAt),
  };
}

export function loadMeta(): Meta {
  try { return sanitizeMeta(JSON.parse(localStorage.getItem(META_KEY) || 'null')); } catch { return defaultMeta(); }
}
export function saveMeta(m: Meta) {
  try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { /* ignore */ }
}

export type Result = { ok: true; meta: Meta; msg: string } | { ok: false; error: string };

export function buyHero(m: Meta, id: string): Result {
  const h = heroDef(id);
  if (!h) return { ok: false, error: t('Такого бойца нет') };
  if (h.source !== 'shop') return { ok: false, error: t('Этот боец выпадает из сундуков') };
  if (m.heroes.includes(id)) return { ok: false, error: t('Уже куплен') };
  const price = h.price ?? 0;
  if (m.wallet < price) return { ok: false, error: t('Не хватает монет: нужно {n}', { n: price }) };
  return { ok: true, msg: t('{name} присоединился к отряду', { name: t(h.name) }), meta: { ...m, wallet: m.wallet - price, heroes: [...m.heroes, id] } };
}

export function buyWeapon(m: Meta, id: string): Result {
  const def = WEAPON_BY_ID[id];
  const price = WEAPON_PRICES[id];
  if (!def || price === undefined) return { ok: false, error: t('Такого оружия нет') };
  if (m.weapons.includes(id)) return { ok: false, error: t('Уже куплено') };
  if (m.wallet < price) return { ok: false, error: t('Не хватает монет: нужно {n}', { n: price }) };
  return { ok: true, msg: t('{name} куплен', { name: t(def.name) }), meta: { ...m, wallet: m.wallet - price, weapons: [...m.weapons, id] } };
}

export function setLoadout(m: Meta, hero: string, weapon: string | null): Meta {
  const h = m.heroes.includes(hero) ? hero : m.loadout.hero;
  const w = weapon && m.weapons.includes(weapon) ? weapon : null;
  return { ...m, loadout: { ...m.loadout, hero: h, weapon: w } };
}

export function setCompanion(m: Meta, id: string | null): Meta {
  const c = id && m.companions.includes(id) ? id : null;
  return { ...m, loadout: { ...m.loadout, companion: c } };
}

export function buyCompanion(m: Meta, id: string): Result {
  const c = COMPANION_BY_ID[id];
  if (!c) return { ok: false, error: t('Такого компаньона нет') };
  if (m.companions.includes(id)) return { ok: false, error: t('Уже куплен') };
  if (m.gems < c.price) return { ok: false, error: t('Не хватает кристаллов: нужно {n} 💎', { n: c.price }) };
  return { ok: true, msg: t('{name} теперь с вами', { name: t(c.name) }), meta: { ...m, gems: m.gems - c.price, companions: [...m.companions, id] } };
}

// ---- косметика (искры 🔶)
export function buyCosmetic(m: Meta, id: string): Result {
  const c = COSMETIC_BY_ID[id];
  if (!c) return { ok: false, error: t('Такой косметики нет') };
  if (m.cosmetics.includes(id)) return { ok: false, error: t('Уже куплено') };
  if (m.sparks < c.price) return { ok: false, error: t('Не хватает искр: нужно {n} 🔶', { n: c.price }) };
  return { ok: true, msg: t('{name} куплен', { name: t(c.name) }), meta: { ...m, sparks: m.sparks - c.price, cosmetics: [...m.cosmetics, id] } };
}

// надеть / снять: одна вещь на каждый вид (след или трассер)
export function toggleCosmetic(m: Meta, id: string): Result {
  const c = COSMETIC_BY_ID[id];
  if (!c || !m.cosmetics.includes(id)) return { ok: false, error: t('Сначала купите') };
  const on = c.kind === 'trail' ? m.loadout.trail === id : m.loadout.tracer === id;
  const next = on ? null : id;
  const loadout = c.kind === 'trail' ? { ...m.loadout, trail: next } : { ...m.loadout, tracer: next };
  return { ok: true, msg: on ? t('{name} снят', { name: t(c.name) }) : t('{name} надет', { name: t(c.name) }), meta: { ...m, loadout } };
}

export function runCosmetics(m: Meta): { trail: string | null; tracer: string | null } {
  return { trail: m.loadout.trail, tracer: m.loadout.tracer };
}

export function cosmeticList(kind: Cosmetic['kind']): Cosmetic[] { return COSMETICS.filter((c) => c.kind === kind); }

export function questDone(q: Quest, t: Totals): boolean { return q.progress(t) >= q.goal; }

export function claimQuest(m: Meta, id: string): Result {
  const q = QUESTS.find((x) => x.id === id);
  if (!q) return { ok: false, error: t('Нет такого квеста') };
  if (m.claimed.includes(id)) return { ok: false, error: t('Награда уже получена') };
  if (!questDone(q, m.totals)) return { ok: false, error: t('Квест ещё не выполнен') };
  const gems = q.gems ?? 0;
  const msg = gems ? t('+{n} 🪙 и +{g} 💎', { n: q.reward, g: gems }) : t('+{n} 🪙', { n: q.reward });
  return { ok: true, msg, meta: { ...m, wallet: m.wallet + q.reward, gems: m.gems + gems, claimed: [...m.claimed, id] } };
}

// начало похода — считаем его в статистике
export function countRun(m: Meta): Meta {
  return { ...m, totals: { ...m.totals, runs: m.totals.runs + 1 } };
}

// Учёт похода. Передаём ПРИРОСТ с прошлого учёта (монеты, убийства), поэтому
// один и тот же поход можно учитывать несколько раз (победа, потом смерть) без двойного счёта.
export function bankRun(m: Meta, d: { coins: number; sparks?: number; killsBy: Record<string, number>; floor: number; won: boolean }): Meta {
  const killsBy = { ...m.totals.killsBy };
  for (const [k, v] of Object.entries(d.killsBy)) killsBy[k] = (killsBy[k] || 0) + Math.max(0, v);
  const coins = Math.max(0, d.coins);
  // кристаллы: 2 за каждого босса в этом походе и 5 за победу
  const bosses = Math.max(0, d.killsBy.slimeKing || 0) + Math.max(0, d.killsBy.lich || 0);
  const gems = bosses * 2 + (d.won ? 5 : 0);
  return {
    ...m,
    wallet: m.wallet + coins,
    gems: m.gems + gems,
    sparks: m.sparks + Math.max(0, d.sparks ?? 0), // искры — только за испытания
    totals: {
      ...m.totals,
      coinsEarned: m.totals.coinsEarned + coins,
      wins: m.totals.wins + (d.won ? 1 : 0),
      bestFloor: Math.max(m.totals.bestFloor, d.floor),
      killsBy,
    },
  };
}

// Герой для похода: выбранный боец, во второй слот — выбранное купленное оружие.
// компаньон для похода (или null)
export function runCompanion(m: Meta): string | null { return m.loadout.companion; }

export function runHero(m: Meta): HeroDef {
  const base = heroDef(m.loadout.hero) ?? HEROES[0];
  const w2 = m.loadout.weapon ?? base.weapons[1];
  return { ...base, weapons: [base.weapons[0], w2] };
}

// ---- сундуки за 🪙 и колесо фортуны ----

export type ChestResult =
  | { ok: true; meta: Meta; msg: string; drop: { heroId: string; rarity: Rarity; refund: number } }
  | { ok: false; error: string };

// Открывает сундук: боец из пула, повтор возвращает монеты по редкости
export function openChest(m: Meta, rnd: () => number = Math.random): ChestResult {
  if (m.wallet < CHEST_PRICE) return { ok: false, error: t('Не хватает монет: нужно {n}', { n: CHEST_PRICE }) };
  const roll = rollChestHero(CHEST_POOL, rnd);
  if (!roll) return { ok: false, error: t('В сундуках пока нет бойцов') };
  const owned = m.heroes.includes(roll.hero.id);
  const refund = owned ? RARITY_BY_ID[roll.rarity].dupe : 0;
  const msg = owned
    ? t('{name} уже в отряде: +{n} 🪙', { name: t(roll.hero.name), n: refund })
    : t('{name} присоединился к отряду', { name: t(roll.hero.name) });
  return {
    ok: true,
    msg,
    drop: { heroId: roll.hero.id, rarity: roll.rarity, refund },
    meta: { ...m, wallet: m.wallet - CHEST_PRICE + refund, heroes: owned ? m.heroes : [...m.heroes, roll.hero.id] },
  };
}

export type WheelResult =
  | { ok: true; meta: Meta; msg: string; index: number; prize: WheelPrize }
  | { ok: false; error: string };

// Бесплатное вращение раз в час
export function spinWheel(m: Meta, now: number = Date.now(), rnd: () => number = Math.random): WheelResult {
  const left = wheelReadyIn(m.wheelAt, now);
  if (left > 0) return { ok: false, error: t('Следующее вращение через {n}', { n: formatWait(left) }) };
  const index = rollWheel(rnd);
  const prize = WHEEL_PRIZES[index];
  const meta: Meta = prize.kind === 'coins'
    ? { ...m, wallet: m.wallet + prize.amount, wheelAt: now }
    : { ...m, sparks: m.sparks + prize.amount, wheelAt: now };
  return { ok: true, index, prize, msg: `+${prizeLabel(prize)}`, meta };
}
