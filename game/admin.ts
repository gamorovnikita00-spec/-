// Личная админ-панель для проверки игры (например, на телефоне). Включается ссылкой ?admin=1,
// выключается ?admin=0. Это не защита: кто знает про панель, тот её откроет. Перед публикацией в Яндекс Играх убрать.
import { HEROES } from './heroes';
import { WEAPONS } from './weapons';
import { COSMETICS } from './cosmetics';
import { COMPANIONS } from './companions';
import { defaultMeta, type Meta } from './meta';

export const ADMIN_KEY = 'ember_admin';

export function adminEnabled(): boolean {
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
