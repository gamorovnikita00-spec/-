// Яндекс Игры: подключение SDK. Работает только когда игра открыта на Яндексе (из архива Консоли).
// В APK, при `npm run dev` и на других сайтах SDK нет: скрипт не загрузится, и все вызовы тихо пропускаются.
interface YaGamesSdk {
  features?: {
    LoadingAPI?: { ready: () => void };
    GameplayAPI?: { start: () => void; stop: () => void };
  };
}

declare global {
  interface Window {
    YaGames?: { init: () => Promise<YaGamesSdk> };
  }
}

let sdk: YaGamesSdk | null = null;
let started = false;
let loaded = false;
let playing = false;
const queue: ((y: YaGamesSdk) => void)[] = [];

function whenReady(fn: (y: YaGamesSdk) => void) {
  if (sdk) fn(sdk);
  else queue.push(fn);
}

// Загружаем /sdk.js один раз. Если его нет — ничего не происходит.
export function initYandexSdk() {
  if (typeof document === 'undefined' || started) return;
  started = true;
  const s = document.createElement('script');
  s.src = '/sdk.js';
  s.async = true;
  s.onload = () => {
    window.YaGames?.init()
      .then((y) => { sdk = y; queue.splice(0).forEach((f) => f(y)); })
      .catch(() => { /* SDK не поднялся — играем без него */ });
  };
  s.onerror = () => { /* нет SDK (APK, dev) — играем без него */ };
  document.head.appendChild(s);
}

// Игра готова к запуску: меню показано.
export function sdkLoadingReady() {
  if (loaded) return;
  loaded = true;
  whenReady((y) => y.features?.LoadingAPI?.ready());
}

// Игровой процесс идёт (поход, без паузы и выбора перка). Пары start/stop не дублируются.
export function sdkGameplayStart() {
  if (playing) return;
  playing = true;
  whenReady((y) => y.features?.GameplayAPI?.start());
}

export function sdkGameplayStop() {
  if (!playing) return;
  playing = false;
  whenReady((y) => y.features?.GameplayAPI?.stop());
}
