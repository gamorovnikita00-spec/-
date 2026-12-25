// Настройки игры. Хранятся в localStorage и применяются сразу:
// движок и рендер читают getSettings() каждый кадр, поэтому ползунки работают на лету.

export type Lang = 'ru' | 'en';

export interface Settings {
  lang: Lang;          // язык интерфейса и текстов игры
  // звук
  muted: boolean;      // общий звук (M в игре)
  sfxVol: number;      // 0..1 громкость эффектов
  musicVol: number;    // 0..1 громкость музыки
  // картинка
  shake: number;       // 0..1 сила тряски экрана, 0 — выключить
  lighting: boolean;   // динамическое освещение (круги света и темнота по углам)
  particles: number;   // 0..1 количество частиц, 0 — выключить
  dmgNumbers: boolean; // числа урона над врагами
  // удобство
  hints: boolean;      // подсказки управления и кнопка действия
  arrow: boolean;      // стрелка цели (портал / босс)
  fps: boolean;        // счётчик кадров в углу
}

export const DEFAULT_SETTINGS: Settings = {
  lang: 'ru',
  muted: false,
  sfxVol: 0.8,
  musicVol: 0.6,
  shake: 1,
  lighting: true,
  particles: 1,
  dmgNumbers: true,
  hints: true,
  arrow: true,
  fps: false,
};

const KEY = 'ember_settings_v1';
const clamp01 = (v: unknown, def: number) => (typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(1, v)) : def);
const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);

export function sanitizeSettings(raw: unknown, base: Settings = DEFAULT_SETTINGS): Settings {
  const s = { ...base };
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Record<string, unknown>;
  s.lang = r.lang === 'en' || r.lang === 'ru' ? r.lang : s.lang;
  s.muted = bool(r.muted, s.muted);
  s.lighting = bool(r.lighting, s.lighting);
  s.dmgNumbers = bool(r.dmgNumbers, s.dmgNumbers);
  s.hints = bool(r.hints, s.hints);
  s.arrow = bool(r.arrow, s.arrow);
  s.fps = bool(r.fps, s.fps);
  s.sfxVol = clamp01(r.sfxVol, s.sfxVol);
  s.musicVol = clamp01(r.musicVol, s.musicVol);
  s.shake = clamp01(r.shake, s.shake);
  s.particles = clamp01(r.particles, s.particles);
  return s;
}

function detectLang(): Lang {
  const nav = typeof navigator !== 'undefined' ? navigator.language || '' : '';
  return nav.toLowerCase().startsWith('ru') ? 'ru' : 'en';
}

let cur: Settings = { ...DEFAULT_SETTINGS };
const listeners = new Set<(s: Settings) => void>();

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* приватный режим — не страшно */ }
}

export function loadSettings(): Settings {
  let raw: unknown = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { raw = null; }
  cur = sanitizeSettings(raw);
  // первый запуск: язык по браузеру (русский, если браузер русский; иначе английский)
  if (!(raw && typeof raw === 'object' && 'lang' in raw)) cur = { ...cur, lang: detectLang() };
  return cur;
}

export function getSettings(): Settings { return cur; }

export function applySettings(patch: Partial<Settings>): Settings {
  cur = sanitizeSettings({ ...cur, ...patch }, cur);
  persist();
  for (const cb of listeners) cb(cur);
  return cur;
}

export function resetSettings(): Settings {
  cur = { ...DEFAULT_SETTINGS };
  persist();
  for (const cb of listeners) cb(cur);
  return cur;
}

export function onSettingsChange(cb: (s: Settings) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

loadSettings();
