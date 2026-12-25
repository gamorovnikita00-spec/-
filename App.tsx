import { useEffect, useMemo, useRef, useState } from 'react';
import { Game, WIN_FLOOR, type Stats } from './game/engine';
import { HEROES, type Perk } from './game/heroes';
import { WEAPONS, RARITY_COLORS, RARITY_NAMES } from './game/weapons';
import { initAudio, setMuted, setSfxVolume, setMusicVolume, sfx } from './game/audio';
import { getSettings, applySettings, resetSettings, onSettingsChange, type Settings } from './game/settings';
import {
  loadMeta, saveMeta, bankRun as bankMeta, countRun, runHero, runCompanion, runCosmetics, heroDef, type Meta,
} from './game/meta';
import { LobbyScreen } from './Lobby';
import { t } from './game/i18n';
import { initYandexSdk, sdkLoadingReady, sdkGameplayStart, sdkGameplayStop } from './game/ysdk';
import { Sprite, Overlay, Snow } from './ui';

// экраны: заставка-меню (с арсеналом, справкой, настройками), лобби-комната и поход
type View = 'title' | 'arsenal' | 'help' | 'settings';
type Screen = 'menu' | 'lobby' | 'game';

function fmtTime(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

// текущие настройки как React-состояние: компоненты перерисовываются при каждом изменении
function useSettings(): Settings {
  const [s, setS] = useState<Settings>(getSettings());
  useEffect(() => onSettingsChange(setS), []);
  return s;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('menu');
  const [view, setView] = useState<View>('title');
  const [meta, setMeta] = useState<Meta>(() => loadMeta());
  const [runId, setRunId] = useState(0);
  // этаж старта: можно выбрать любой уже пройденный (не выше лучшего достигнутого)
  const [pickedFloor, setPickedFloor] = useState(1);
  const maxStartFloor = Math.min(WIN_FLOOR, Math.max(1, meta.totals.bestFloor));
  const startFloor = Math.min(pickedFloor, maxStartFloor);
  const startFloorRef = useRef(startFloor);
  startFloorRef.current = startFloor;
  const [paused, setPaused] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false); // настройки поверх паузы
  const [perks, setPerks] = useState<Perk[] | null>(null);
  const [dead, setDead] = useState<Stats | null>(null);
  const [win, setWin] = useState<Stats | null>(null);
  const settings = useSettings();
  const gameRef = useRef<Game | null>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const uiRef = useRef<HTMLCanvasElement>(null);
  const metaRef = useRef(meta);
  metaRef.current = meta;
  // сколько монет и убийств уже учтено за текущий поход (чтобы ничего не посчитать дважды)
  const runBankRef = useRef({ coins: 0, sparks: 0, killsBy: {} as Record<string, number>, won: false });

  // громкость и звук из настроек применяются сразу, даже во время игры
  useEffect(() => { setSfxVolume(settings.sfxVol); }, [settings.sfxVol]);
  useEffect(() => { setMusicVolume(settings.musicVol); }, [settings.musicVol]);
  useEffect(() => { setMuted(settings.muted); }, [settings.muted]);

  useEffect(() => { saveMeta(meta); }, [meta]);

  // Яндекс Игры: SDK грузится один раз; без SDK (APK, dev) вызовы ничего не делают
  useEffect(() => { initYandexSdk(); sdkLoadingReady(); }, []);

  // снаряжение, с которым идёт поход: меняется только при смене бойца или оружия
  const runKey = `${meta.loadout.hero}|${meta.loadout.weapon}`;

  // Учёт похода: прирост монет и убийств с прошлого учёта. Вызывается при победе, смерти,
  // перезапуске и выходе в меню, так что ни одна монета не теряется и не считается дважды.
  const bank = (s: Stats, won: boolean) => {
    const rb = runBankRef.current;
    const killsBy: Record<string, number> = {};
    for (const [k, v] of Object.entries(s.killsBy)) killsBy[k] = v - (rb.killsBy[k] || 0);
    const takeWin = won && !rb.won;
    if (takeWin) rb.won = true;
    const coins = s.coins - rb.coins;
    const sparks = s.sparks - rb.sparks;
    rb.coins = s.coins; rb.sparks = s.sparks; rb.killsBy = { ...s.killsBy };
    setMeta((m) => bankMeta(m, { coins, sparks, killsBy, floor: s.floor, won: takeWin }));
  };

  useEffect(() => {
    if (screen !== 'game') return;
    const cv = cvRef.current; const ui = uiRef.current;
    if (!cv || !ui) return;
    let cancelled = false;
    const boot = () => {
      if (cancelled) return;
      runBankRef.current = { coins: 0, sparks: 0, killsBy: {}, won: false };
      setMeta((m) => countRun(m));
      const g = new Game(cv, ui, runHero(metaRef.current), {
        onDead: (s) => { bank(s, false); setDead(s); sdkGameplayStop(); },
        onWin: (s) => { bank(s, true); setWin(s); sdkGameplayStop(); },
        onPerks: (p) => { setPerks(p); sdkGameplayStop(); },
        onPause: (p) => { setPaused(p); if (p) sdkGameplayStop(); else sdkGameplayStart(); },
      }, { companion: runCompanion(metaRef.current), cosmetics: runCosmetics(metaRef.current), startFloor: startFloorRef.current });
      gameRef.current = g;
      g.start();
      sdkGameplayStart();
    };
    // wait a moment for the pixel font so canvas text is crisp
    const fonts = (document as any).fonts;
    if (fonts?.load) {
      Promise.race([fonts.load('12px "Press Start 2P"'), new Promise((r) => setTimeout(r, 800))]).then(boot, boot);
    } else boot();
    return () => {
      cancelled = true;
      // уходим из похода (меню, перезапуск): учитываем то, что успели заработать
      const g = gameRef.current;
      if (g) bank(g.statsNow(), false);
      gameRef.current?.destroy();
      gameRef.current = null;
      sdkGameplayStop();
      setPaused(false); setPerks(null); setDead(null); setWin(null); setSettingsOpen(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, runId, runKey]);

  // M — звук вкл/выкл (сохраняется в настройках)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'm') applySettings({ muted: !getSettings().muted });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const start = () => {
    initAudio();
    sfx('pick');
    setRunId((x) => x + 1);
    setScreen('game');
  };
  const toMenu = () => { setPaused(false); setScreen('lobby'); };
  const toTitle = () => { setScreen('menu'); setView('title'); };
  const go = (v: View) => { setView(v); sfx('click'); };

  // ------------------------------------------------------------------ game screen
  if (screen === 'game') {
    return (
      <div className="relative h-full w-full bg-black">
        <canvas ref={cvRef} className="pixelated absolute left-0 top-0" />
        <canvas ref={uiRef} className="absolute left-0 top-0" style={{ cursor: 'none' }} />

        <button
          onClick={() => applySettings({ muted: !settings.muted })}
          className="absolute bottom-3 left-3 z-10 border-2 border-slate-600 bg-black/60 px-2 py-1 text-[10px] text-slate-300 hover:text-white"
        >
          {settings.muted ? t('🔇 звук выкл (M)') : t('🔊 звук (M)')}
        </button>
        <button
          onClick={() => gameRef.current?.togglePause()}
          className="absolute bottom-3 left-44 z-10 border-2 border-slate-600 bg-black/60 px-2 py-1 text-[10px] text-slate-300 hover:text-white"
        >
          ⏸ {t('пауза (Esc)')}
        </button>

        {paused && !settingsOpen && (
          <Overlay>
            <div className="px-panel pop w-[420px] max-w-[92vw] p-6 text-center">
              <h2 className="mb-6 text-xl text-yellow-200">{t('ПАУЗА')}</h2>
              <div className="flex flex-col gap-4">
                <button className="px-btn" onClick={() => gameRef.current?.resume()}>{t('Продолжить')}</button>
                <button className="px-btn alt" onClick={() => setSettingsOpen(true)}>{t('Настройки')}</button>
                <button className="px-btn alt" onClick={() => setRunId((x) => x + 1)}>{t('Начать заново')}</button>
                <button className="px-btn alt" onClick={toMenu}>{t('В лобби')}</button>
              </div>
              <p className="mt-6 text-[9px] leading-5 text-slate-400">{t('WASD — ход · Мышь — прицел и огонь')}<br />{t('ПРОБЕЛ — умение · Q / ПКМ — смена оружия · E — взять')}</p>
            </div>
          </Overlay>
        )}

        {settingsOpen && (
          <Overlay dark>
            <SettingsPanel onBack={() => setSettingsOpen(false)} backLabel={t('← К паузе')} />
          </Overlay>
        )}

        {perks && (
          <Overlay>
            <div className="pop w-[900px] max-w-[96vw] p-4 text-center">
              <h2 className="mb-2 text-lg text-yellow-200 sm:text-2xl">{t('ВЫБЕРИТЕ НАГРАДУ')}</h2>
              <p className="mb-6 text-[10px] text-slate-400">{t('Босс повержен! Усиление останется до конца забега.')}</p>
              <div className="flex flex-col gap-4 sm:flex-row">
                {perks.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => { gameRef.current?.choosePerk(p.id); setPerks(null); sdkGameplayStart(); }}
                    className="px-panel px-tile flex-1 p-4 hover:-translate-y-2"
                  >
                    <div className="mb-3 text-4xl">{p.icon}</div>
                    <div className="mb-3 text-xs text-yellow-200">{t(p.name)}</div>
                    <div className="text-[9px] leading-4 text-slate-300">{t(p.desc)}</div>
                  </button>
                ))}
              </div>
            </div>
          </Overlay>
        )}

        {dead && (
          <Overlay dark>
            <div className="px-panel pop w-[460px] max-w-[92vw] p-6 text-center">
              <h2 className="mb-2 text-2xl text-red-400">{t('ВЫ ПОГИБЛИ')}</h2>
              <p className="mb-5 text-[10px] text-slate-400">{t('{hero} пал в глубинах…', { hero: t(dead.hero) })}</p>
              <StatsTable s={dead} />
              <p className="mt-4 text-[9px] text-yellow-200">{t('Монеты за поход уже в кошельке лобби.')}</p>
              <div className="mt-6 flex flex-col gap-4">
                <button className="px-btn" onClick={() => setRunId((x) => x + 1)}>{t('Ещё раз')}</button>
                <button className="px-btn alt" onClick={toMenu}>{t('В лобби')}</button>
              </div>
            </div>
          </Overlay>
        )}

        {win && (
          <Overlay dark>
            <div className="px-panel pop w-[480px] max-w-[92vw] p-6 text-center">
              <h2 className="title-glow mb-2 text-2xl">{t('ПОБЕДА!')}</h2>
              <p className="mb-5 text-[10px] leading-5 text-slate-300">{t('Вы прошли {n} этажей Глубин Эмбера. Но тьма внизу ещё не кончилась…', { n: win.floor })}</p>
              <StatsTable s={win} />
              <div className="mt-6 flex flex-col gap-4">
                <button className="px-btn" onClick={() => { setWin(null); gameRef.current?.continueAfterWin(); sdkGameplayStart(); }}>{t('Продолжить спуск')}</button>
                <button className="px-btn alt" onClick={toMenu}>{t('В лобби')}</button>
              </div>
            </div>
          </Overlay>
        )}
      </div>
    );
  }

  // ------------------------------------------------------------------ лобби: комната, по которой ходит герой
  if (screen === 'lobby') {
    return <LobbyScreen meta={meta} setMeta={setMeta} onStart={start} onMenu={toTitle} startFloor={startFloor} maxFloor={maxStartFloor} setStartFloor={setPickedFloor} />;
  }

  // ------------------------------------------------------------------ заставка
  const hero = heroDef(meta.loadout.hero) ?? HEROES[0];

  return (
    <div className="relative h-full w-full overflow-y-auto bg-[radial-gradient(ellipse_at_top,#2a1f4a_0%,#0b0b18_65%)]">
      <Embers />
      <Snow />
      <div className="relative mx-auto flex min-h-full max-w-5xl flex-col items-center px-4 py-8">

        {/* ---------- заставка ---------- */}
        {view === 'title' && (
          <div key="title" className="view-in flex min-h-[90vh] w-full flex-col items-center justify-center">
            <div className="title-drop mb-2 text-center">
              <h1 className="title-glow text-4xl leading-tight sm:text-6xl">{t('ПИКСЕЛЬНЫЙ РЫЦАРЬ')}</h1>
              <p className="mt-4 text-[10px] text-orange-200 sm:text-xs">{t('пиксельный рогалик · глубины, оружие, боссы')}</p>
            </div>

            <div className="floaty my-6">
              <Sprite id={`h_${hero.id}`} size={6} />
            </div>

            <div className="flex flex-col items-center gap-4">
              <button className="px-btn menu-btn menu-btn-primary menu-in text-sm" style={{ animationDelay: '0.15s' }} onClick={() => setScreen('lobby')}>▶ {t('Играть')}</button>
              <button className="px-btn alt menu-btn menu-in text-sm" style={{ animationDelay: '0.22s' }} onClick={() => go('arsenal')}>{t('Арсенал')}</button>
              <button className="px-btn alt menu-btn menu-in text-sm" style={{ animationDelay: '0.29s' }} onClick={() => go('settings')}>{t('Настройки')}</button>
              <button className="px-btn alt menu-btn menu-in text-sm" style={{ animationDelay: '0.36s' }} onClick={() => go('help')}>{t('Как играть')}</button>
            </div>

            {meta.totals.bestFloor > 0 && <div className="mt-8 text-[9px] text-slate-400">{t('Рекорд: этаж {n}', { n: meta.totals.bestFloor })}</div>}
            <div className="mt-4 text-[8px] text-slate-500">{t('Монет: {n}', { n: meta.wallet })} · {t('Герой: {name}', { name: t(hero.name) })}</div>
          </div>
        )}

        {view !== 'title' && (
          <div key={view} className="view-in w-full">
            <div className="mb-6 flex items-center justify-between gap-3">
              <button className="px-btn alt text-[10px]" onClick={toTitle}>{t('← Назад')}</button>
              <h2 className="title-glow text-center text-base sm:text-2xl">
                {view === 'arsenal' ? t('Арсенал') : view === 'help' ? t('Как играть') : t('Настройки')}
              </h2>
              <span className="w-[100px]" />
            </div>

            {view === 'arsenal' && (
              <div className="w-full">
                <p className="mb-4 text-center text-[9px] leading-5 text-slate-400">{t('{n} видов оружия: стволы, магия, холодное. Редкое оружие выпадает из сундуков.', { n: WEAPONS.length })}</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {WEAPONS.map((w) => (
                    <div key={w.id} className="px-panel px-tile flex flex-col items-center p-3" style={{ borderColor: RARITY_COLORS[w.rarity] }}>
                      <div className="flex h-14 items-center justify-center"><Sprite id={`w_${w.id}`} size={w.id === 'sniper' || w.id === 'railgun' || w.id === 'katana' || w.id === 'rifle' ? 3 : 4} /></div>
                      <div className="mt-2 text-center text-[9px] leading-4" style={{ color: RARITY_COLORS[w.rarity] }}>{t(w.name)}</div>
                      <div className="mt-1 text-[7px] text-slate-500">{t(RARITY_NAMES[w.rarity])}</div>
                      <div className="mt-2 text-center text-[8px] leading-4 text-slate-400">{t(w.desc)}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {view === 'help' && (
              <div className="px-panel mx-auto w-full max-w-2xl p-5 text-[10px] leading-6 text-slate-200">
                <p className="mb-3 text-yellow-200">{t('Управление')}</p>
                <ul className="mb-5 space-y-1">
                  <li><b className="text-white">WASD / {t('стрелки')}</b> — {t('движение')}</li>
                  <li><b className="text-white">{t('Мышь')}</b> — {t('прицел')}, <b className="text-white">{t('ЛКМ')}</b> — {t('огонь (удерживайте)')}</li>
                  <li><b className="text-white">{t('ПРОБЕЛ')}</b> — {t('умение героя')}</li>
                  <li><b className="text-white">Q / {t('ПКМ')} / {t('колесо')}</b> — {t('сменить оружие')}</li>
                  <li><b className="text-white">E</b> — {t('взять оружие, войти в портал')}</li>
                  <li><b className="text-white">Esc</b> — {t('пауза')}, <b className="text-white">M</b> — {t('звук')}</li>
                  <li>{t('На телефоне: левый палец — ход, правый — прицел и стрельба')}</li>
                </ul>
                <p className="mb-3 text-yellow-200">{t('Лобби и валюта')}</p>
                <ul className="mb-5 space-y-2 text-slate-300">
                  <li>{t('• В комнате ходите WASD / стрелками или кликом. Подойдите к жителю и нажмите E (или кликните по нему).')}</li>
                  <li>{t('• Торговка Ива стоит за прилавком: бойцы и оружие покупаются за монеты 🪙, компаньоны — за кристаллы 💎.')}</li>
                  <li>{t('• Старейшина Орм стоит в глубине комнаты и выдаёт квесты: награды в 🪙 и иногда 💎.')}</li>
                  <li>{t('• Сундук — снаряжение: боец, второе оружие и компаньон. Портал — начать поход.')}</li>
                  <li>{t('• Кристаллы 💎 падают за убийство боссов (2) и победу (5).')}</li>
                </ul>
                <p className="mb-3 text-yellow-200">{t('Как выжить')}</p>
                <ul className="space-y-2 text-slate-300">
                  <li>{t('• Двери комнат закрываются, пока вы не победите все волны.')}</li>
                  <li>{t('• Каждый выстрел тратит энергию (синие шары от врагов). Пистолет и холодное оружие бесплатны.')}</li>
                  <li>{t('• Броня восстанавливается, если не получать урон. Здоровье — только сердцами.')}</li>
                  <li>{t('• Меч и топор отбивают вражеские пули. Бочки взрываются!')}</li>
                  <li>{t('• Лук и рельсотрон нужно заряжать: держите ЛКМ, отпустите для выстрела.')}</li>
                  <li>{t('• В конце этажа — босс. После победы выбирайте награду и прыгайте в портал.')}</li>
                  <li>{t('• <b>Серия убийств</b>: убивайте врагов подряд (пауза не больше 3 секунд) — монеты за убийства растут до x4, а за рубеж x5, x10, x15… звучит фанфары.')}</li>
                  <li>{t('• Комната зачищена — вся оставшаяся добыча сама летит к вам. Стрелка у края экрана показывает путь к порталу или боссу.')}</li>
                </ul>
              </div>
            )}

            {view === 'settings' && <SettingsPanel onBack={toTitle} backLabel={t('← В меню')} inline />}
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ settings
function SettingsPanel({ onBack, backLabel, inline }: { onBack: () => void; backLabel: string; inline?: boolean }) {
  const s = useSettings();
  const [fs, setFs] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const on = () => setFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  const toggleFs = () => {
    try {
      if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.();
    } catch { /* браузер не разрешил */ }
  };

  const pct = (v: number) => `${Math.round(v * 100)}%`;

  return (
    <div className={`px-panel pop w-[640px] max-w-[94vw] max-h-[90vh] overflow-y-auto p-5 ${inline ? 'mx-auto' : ''}`} style={{ cursor: 'default' }}>
      <h2 className="mb-4 text-center text-base text-yellow-200 sm:text-lg">{t('НАСТРОЙКИ')}</h2>

      <Section title={t('Язык')}>
        <Row label={t('Язык текстов')}>
          <button className={`opt-toggle ${s.lang === 'ru' ? 'on' : ''}`} onClick={() => { applySettings({ lang: 'ru' }); sfx('click', 0.6); }}>Русский</button>
          <button className={`opt-toggle ${s.lang === 'en' ? 'on' : ''}`} onClick={() => { applySettings({ lang: 'en' }); sfx('click', 0.6); }}>English</button>
        </Row>
      </Section>

      <Section title={t('Звук')}>
        <Toggle label={t('Звук')} on={!s.muted} onChange={(on) => applySettings({ muted: !on })} />
        <Slider label={t('Эффекты')} value={s.sfxVol} onChange={(v) => applySettings({ sfxVol: v })} onRelease={() => sfx('pick', 0.8)} display={pct(s.sfxVol)} />
        <Slider label={t('Музыка')} value={s.musicVol} onChange={(v) => applySettings({ musicVol: v })} display={pct(s.musicVol)} />
      </Section>

      <Section title={t('Картинка')}>
        <Slider label={t('Тряска экрана')} value={s.shake} onChange={(v) => applySettings({ shake: v })} display={s.shake === 0 ? t('выкл') : pct(s.shake)} />
        <Slider label={t('Частицы')} value={s.particles} onChange={(v) => applySettings({ particles: v })} display={s.particles === 0 ? t('выкл') : pct(s.particles)} />
        <Toggle label={t('Освещение')} on={s.lighting} onChange={(on) => applySettings({ lighting: on })} />
        <Toggle label={t('Числа урона')} on={s.dmgNumbers} onChange={(on) => applySettings({ dmgNumbers: on })} />
        <Toggle label={t('Счётчик FPS')} on={s.fps} onChange={(on) => applySettings({ fps: on })} />
        <Row label={t('Полный экран')}><button className={`opt-toggle ${fs ? 'on' : ''}`} onClick={toggleFs}>{fs ? t('ВКЛ') : t('ВЫКЛ')}</button></Row>
      </Section>

      <Section title={t('Удобство')}>
        <Toggle label={t('Подсказки E')} on={s.hints} onChange={(on) => applySettings({ hints: on })} />
        <Toggle label={t('Стрелка к цели')} on={s.arrow} onChange={(on) => applySettings({ arrow: on })} />
      </Section>

      <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        <button className="px-btn alt text-[10px]" onClick={() => { resetSettings(); sfx('click'); }}>{t('Сбросить')}</button>
        <button className="px-btn text-[10px]" onClick={onBack}>{backLabel}</button>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-5">
      <div className="mb-1 text-[10px] text-orange-300">{title}</div>
      <div>{children}</div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="settings-row">
      <div className="text-[9px] text-slate-200">{label}</div>
      <div className="col-span-2 flex justify-end">{children}</div>
    </div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="settings-row">
      <div className="text-[9px] text-slate-200">{label}</div>
      <div />
      <div className="flex justify-end">
        <button className={`opt-toggle ${on ? 'on' : ''}`} onClick={() => { onChange(!on); sfx('click', 0.6); }}>{on ? t('ВКЛ') : t('ВЫКЛ')}</button>
      </div>
    </div>
  );
}

function Slider({ label, value, onChange, onRelease, display }: { label: string; value: number; onChange: (v: number) => void; onRelease?: () => void; display: string }) {
  return (
    <div className="settings-row">
      <div className="text-[9px] text-slate-200">{label}</div>
      <input
        type="range" min={0} max={100} step={5} value={Math.round(value * 100)}
        className="px-range"
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        onPointerUp={() => onRelease?.()}
      />
      <div className="text-right text-[9px] text-yellow-100">{display}</div>
    </div>
  );
}

function StatsTable({ s }: { s: Stats }) {
  const rows: [string, string][] = [
    [t('Этаж'), String(s.floor)],
    [t('Убито врагов'), String(s.kills)],
    [t('Монеты'), String(s.coins)],
    [t('Лучшая серия'), `x${s.streak}`],
    [t('Время'), fmtTime(s.time)],
  ];
  return (
    <div className="space-y-2 border-2 border-slate-700 bg-black/40 p-3 text-[10px]">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between"><span className="text-slate-400">{k}</span><span className="text-yellow-100">{v}</span></div>
      ))}
    </div>
  );
}

function Embers() {
  const dots = useMemo(() => Array.from({ length: 28 }, (_, i) => ({ i, l: Math.random() * 100, d: 4 + Math.random() * 6, s: 2 + Math.random() * 3, de: Math.random() * 6 })), []);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {dots.map((d) => (
        <span
          key={d.i}
          className="absolute bottom-0 bg-orange-400"
          style={{ left: `${d.l}%`, width: d.s, height: d.s, opacity: 0.7, animation: `rise ${d.d}s linear ${d.de}s infinite` }}
        />
      ))}
      <style>{`@keyframes rise { from { transform: translateY(0); opacity: .9 } to { transform: translateY(-100vh); opacity: 0 } }`}</style>
    </div>
  );
}
