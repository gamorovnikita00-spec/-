// Личная админ-панель для проверки игры (например, на телефоне). Включается ссылкой ?admin=1,
// выключается ?admin=0. Это не защита: кто знает про панель, тот её откроет. Перед публикацией в Яндекс Играх убрать.
import { HEROES } from './heroes';
import { WEAPONS } from './weapons';
import { COSMETICS } from './cosmetics';
import { COMPANIONS } from './companions';
import { defaultMeta, type Meta } from './meta';

export const ADMIN_KEY = 'ember_admin';

// В режиме разработки (npm run dev) панель открыта всегда. В готовой сборке — только по ?admin=1.
export const IS_DEV: boolean = (() => {
  try { return !!(import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV; } catch { return false; }
})();

export function adminEnabled(): boolean {
  if (IS_DEV) return true;
  try { return localStorage.getItem(ADMIN_KEY) === '1'; } catch { return false; }
}

// Читаем ?admin=1 / ?admin=0 из адреса и запоминаем на устройстве
export function adminFromUrl(): void {
  if (typeof location === 'undefined') return;
  const q = new URLSearchParams(location.search);
  if (!q.has('admin')) return;
  try {
    if (q.get('admin') === '0') localStorage.removeItem(ADMIN_KEY);
    else localStorage.setItem(ADMIN_KEY, '1');
  } catch { /* приватный режим — ничего не сохраняем */ }
}

export function adminDisable(): void {
  try { localStorage.removeItem(ADMIN_KEY); } catch { /* нечего делать */ }
}

export function adminGrant(m: Meta, g: { coins?: number; sparks?: number; gems?: number }): Meta {
  return { ...m, wallet: m.wallet + (g.coins ?? 0), sparks: m.sparks + (g.sparks ?? 0), gems: m.gems + (g.gems ?? 0) };
}

// открывает всех героев, всё оружие, всю косметику и компаньонов
export function adminUnlockAll(m: Meta): Meta {
  return {
    ...m,
    heroes: HEROES.map((h) => h.id),
    weapons: WEAPONS.map((w) => w.id),
    cosmetics: COSMETICS.map((c) => c.id),
    companions: COMPANIONS.map((c) => c.id),
  };
}

export function adminReset(): Meta {
  return defaultMeta();
}

// Читы для личной проверки (включаются в админ-панели, действуют в новом забеге)
export interface Cheats { god: boolean; energy: boolean; noCooldown: boolean }
export const CHEATS_KEY = 'ember_cheats';
const NO_CHEATS: Cheats = { god: false, energy: false, noCooldown: false };

export function adminCheats(): Cheats {
  if (!adminEnabled()) return { ...NO_CHEATS };
  try {
    const raw = JSON.parse(localStorage.getItem(CHEATS_KEY) || 'null');
    return { god: !!raw?.god, energy: !!raw?.energy, noCooldown: !!raw?.noCooldown };
  } catch { return { ...NO_CHEATS }; }
}

export function setCheat(c: Cheats): void {
  try { localStorage.setItem(CHEATS_KEY, JSON.stringify(c)); } catch { /* не сохранилось — не страшно */ }
}
