// Перевод интерфейса и текстов игры. t(русский текст) отдаёт текст на выбранном языке.
// Словарь ключуется русским текстом: если перевода нет, показывается русский — ничего не ломается.
// Переменные пишутся как {name}: t('Фаза {n} из 3', { n: 2 }).
import { getSettings, type Lang } from './settings';
import { EN_UI } from './i18n-en-ui';
import { EN_GAME } from './i18n-en-game';
import { EN_DATA } from './i18n-en-data';

const EN: Record<string, string> = { ...EN_DATA, ...EN_GAME, ...EN_UI };

export function currentLang(): Lang {
  return getSettings().lang;
}

export function t(ru: string, vars?: Record<string, string | number>): string {
  let s = currentLang() === 'en' ? (EN[ru] ?? ru) : ru;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return s;
}
