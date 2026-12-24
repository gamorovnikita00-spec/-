import { useEffect, useMemo, useRef, useState } from 'react';
import { Game, type Stats } from './game/engine';
import { HEROES, type Perk } from './game/heroes';
import { WEAPONS, RARITY_COLORS, RARITY_NAMES } from './game/weapons';
import { previewURL } from './game/sprites';
import { initAudio, setMuted, setSfxVolume, setMusicVolume, sfx } from './game/audio';
import { getSettings, applySettings, resetSettings, onSettingsChange, type Settings } from './game/settings';
import type { HeroDef } from './game/types';

// экраны: главное меню, подэкраны меню и сама игра
type View = 'title' | 'heroes' | 'arsenal' | 'help' | 'settings';
type Screen = 'menu' | 'game';

function fmtTime(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function Sprite({ id, size = 4, frame = 0, className = '' }: { id: string; size?: number; frame?: number; className?: string }) {
  const url = useMemo(() => previewURL(id, frame), [id, frame]);
  const [dim, setDim] = useState({ w: 0, h: 0 });
  return (
    <img
      src={url}
      alt=""
      draggable={false}
      onLoad={(e) => setDim({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
      className={`pixelated ${className}`}
      style={{ width: dim.w * size || undefined, height: dim.h * size || undefined }}
    />
  );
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
  const [hero, setHero] = useState<HeroDef>(HEROES[0]);
  const [runId, setRunId] = useState(0);
  const [paused, setPaused] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false); // настройки поверх паузы
  const [perks, setPerks] = useState<Perk[] | null>(null);
  const [dead, setDead] = useState<Stats | null>(null);
  const [win, setWin] = useState<Stats | null>(null);
  const [best, setBest] = useState(0);
  const settings = useSettings();
  const gameRef = useRef<Game | null>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const uiRef = useRef<HTMLCanvasElement>(null);

  // громкость и звук из настроек применяются сразу, даже во время игры
  useEffect(() => { setSfxVolume(settings.sfxVol); }, [settings.sfxVol]);
  useEffect(() => { setMusicVolume(settings.musicVol); }, [settings.musicVol]);
  useEffect(() => { setMuted(settings.muted); }, [settings.muted]);

  useEffect(() => {
    try { setBest(Number(localStorage.getItem('ember_best') || 0)); } catch { /* ignore */ }
  }, [screen, view]);

  useEffect(() => {
    if (screen !== 'game') return;
    const cv = cvRef.current; const ui = uiRef.current;
    if (!cv || !ui) return;
    let cancelled = false;
    const boot = () => {
      if (cancelled) return;
      const g = new Game(cv, ui, hero, {
        onDead: (s) => setDead(s),
        onWin: (s) => setWin(s),
        onPerks: (p) => setPerks(p),
        onPause: (p) => setPaused(p),
      });
      gameRef.current = g;
      g.start();
    };
    // wait a moment for the pixel font so canvas text is crisp
    const fonts = (document as any).fonts;
    if (fonts?.load) {
      Promise.race([fonts.load('12px "Press Start 2P"'), new Promise((r) => setTimeout(r, 800))]).then(boot, boot);
    } else boot();
    return () => {
      cancelled = true;
      gameRef.current?.destroy();
      gameRef.current = null;
      setPaused(false); setPerks(null); setDead(null); setWin(null); setSettingsOpen(false);
    };
  }, [screen, runId, hero]);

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
  const toMenu = () => { setScreen('menu'); setView('title'); };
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
          {settings.muted ? '🔇 звук выкл (M)' : '🔊 звук (M)'}
        </button>
        <button
          onClick={() => gameRef.current?.togglePause()}
          className="absolute bottom-3 left-44 z-10 border-2 border-slate-600 bg-black/60 px-2 py-1 text-[10px] text-slate-300 hover:text-white"
        >
          ⏸ пауза (Esc)
        </button>

        {paused && !settingsOpen && (
          <Overlay>
            <div className="px-panel pop w-[420px] max-w-[92vw] p-6 text-center">
              <h2 className="mb-6 text-xl text-yellow-200">ПАУЗА</h2>
              <div className="flex flex-col gap-4">
                <button className="px-btn" onClick={() => gameRef.current?.resume()}>Продолжить</button>
                <button className="px-btn alt" onClick={() => setSettingsOpen(true)}>Настройки</button>
                <button className="px-btn alt" onClick={() => setRunId((x) => x + 1)}>Начать заново</button>
                <button className="px-btn alt" onClick={toMenu}>В меню</button>
              </div>
              <p className="mt-6 text-[9px] leading-5 text-slate-400">WASD — ход · Мышь — прицел и огонь<br />ПРОБЕЛ — умение · Q / ПКМ — смена оружия · E — взять</p>
            </div>
          </Overlay>
        )}

        {settingsOpen && (
          <Overlay dark>
            <SettingsPanel onBack={() => setSettingsOpen(false)} backLabel="← К паузе" />
          </Overlay>
        )}

        {perks && (
          <Overlay>
            <div className="pop w-[900px] max-w-[96vw] p-4 text-center">
              <h2 className="mb-2 text-lg text-yellow-200 sm:text-2xl">ВЫБЕРИТЕ НАГРАДУ</h2>
              <p className="mb-6 text-[10px] text-slate-400">Босс повержен! Усиление останется до конца забега.</p>
              <div className="flex flex-col gap-4 sm:flex-row">
                {perks.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => { gameRef.current?.choosePerk(p.id); setPerks(null); }}
                    className="px-panel px-tile flex-1 p-4 hover:-translate-y-2"
                  >
                    <div className="mb-3 text-4xl">{p.icon}</div>
                    <div className="mb-3 text-xs text-yellow-200">{p.name}</div>
                    <div className="text-[9px] leading-4 text-slate-300">{p.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          </Overlay>
        )}

        {dead && (
          <Overlay dark>
            <div className="px-panel pop w-[460px] max-w-[92vw] p-6 text-center">
              <h2 className="mb-2 text-2xl text-red-400">ВЫ ПОГИБЛИ</h2>
              <p className="mb-5 text-[10px] text-slate-400">{dead.hero} пал в глубинах…</p>
              <StatsTable s={dead} />
              <div className="mt-6 flex flex-col gap-4">
                <button className="px-btn" onClick={() => setRunId((x) => x + 1)}>Ещё раз</button>
                <button className="px-btn alt" onClick={toMenu}>В меню</button>
              </div>
            </div>
          </Overlay>
        )}

        {win && (
          <Overlay dark>
            <div className="px-panel pop w-[480px] max-w-[92vw] p-6 text-center">
              <h2 className="title-glow mb-2 text-2xl">ПОБЕДА!</h2>
              <p className="mb-5 text-[10px] leading-5 text-slate-300">Вы прошли {win.floor} этажей Глубин Эмбера. Но тьма внизу ещё не кончилась…</p>
              <StatsTable s={win} />
              <div className="mt-6 flex flex-col gap-4">
                <button className="px-btn" onClick={() => { setWin(null); gameRef.current?.continueAfterWin(); }}>Продолжить спуск</button>
                <button className="px-btn alt" onClick={toMenu}>В меню</button>
              </div>
            </div>
          </Overlay>
        )}
      </div>
    );
  }

  // ------------------------------------------------------------------ menu
  return (
    <div className="relative h-full w-full overflow-y-auto bg-[radial-gradient(ellipse_at_top,#2a1f4a_0%,#0b0b18_65%)]">
      <Embers />
      <div className="relative mx-auto flex min-h-full max-w-5xl flex-col items-center px-4 py-8">
        {view === 'title' && (
          <div key="title" className="view-in flex min-h-[90vh] w-full flex-col items-center justify-center">
            <div className="title-drop mb-2 text-center">
              <h1 className="title-glow text-4xl leading-tight sm:text-6xl">EMBER DEPTHS</h1>
              <p className="mt-4 text-[10px] text-orange-200 sm:text-xs">пиксельный рогалик · глубины, оружие, боссы</p>
            </div>

            <div className="floaty my-6">
              <Sprite id={`h_${hero.id}`} size={6} />
            </div>

            <div className="flex flex-col items-center gap-4">
              <button className="px-btn menu-btn menu-btn-primary menu-in text-sm" style={{ animationDelay: '0.15s' }} onClick={() => go('heroes')}>▶ Играть</button>
              <button className="px-btn alt menu-btn menu-in text-sm" style={{ animationDelay: '0.22s' }} onClick={() => go('arsenal')}>Арсенал</button>
              <button className="px-btn alt menu-btn menu-in text-sm" style={{ animationDelay: '0.29s' }} onClick={() => go('settings')}>Настройки</button>
              <button className="px-btn alt menu-btn menu-in text-sm" style={{ animationDelay: '0.36s' }} onClick={() => go('help')}>Как играть</button>
            </div>

            {best > 0 && <div className="mt-8 text-[9px] text-slate-400">Рекорд: этаж {best}</div>}
            <div className="mt-6 text-[8px] text-slate-500">Герой: {hero.name} · смена в «Играть»</div>
          </div>
        )}

        {view !== 'title' && (
          <div key={view} className="view-in w-full">
            <div className="mb-6 flex items-center justify-between">
              <button className="px-btn alt text-[10px]" onClick={() => go('title')}>← Назад</button>
              <h2 className="title-glow text-lg sm:text-2xl">
                {view === 'heroes' ? 'Выбор героя' : view === 'arsenal' ? 'Арсенал' : view === 'help' ? 'Как играть' : 'Настройки'}
              </h2>
              <span className="w-[120px]" />
            </div>

            {view === 'heroes' && (
              <div className="w-full">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {HEROES.map((h) => (
                    <button
                      key={h.id}
                      onClick={() => { setHero(h); sfx('swap'); }}
                      className={`px-panel px-tile flex flex-col items-center p-3 ${hero.id === h.id ? '!border-yellow-300' : 'opacity-80'}`}
                    >
                      <div className="flex h-[88px] items-end justify-center">
                        <Sprite id={`h_${h.id}`} size={4} className={hero.id === h.id ? 'floaty' : ''} />
                      </div>
                      <div className="mt-3 text-xs text-yellow-100">{h.name}</div>
                      <div className="mt-1 text-[8px] text-slate-400">{h.title}</div>
                    </button>
                  ))}
                </div>

                <div className="px-panel mt-6 grid gap-4 p-4 sm:grid-cols-[1fr_1fr]">
                  <div>
                    <div className="mb-2 text-sm text-yellow-200">{hero.name} — {hero.title}</div>
                    <p className="mb-4 text-[9px] leading-5 text-slate-300">{hero.desc}</p>
                    <Stat label="Здоровье" v={hero.hp} max={8} color="#e0463f" />
                    <Stat label="Броня" v={hero.armor} max={8} color="#9fb3d1" />
                    <Stat label="Энергия" v={hero.energy} max={300} color="#4aa8ff" />
                    <Stat label="Скорость" v={hero.speed} max={100} color="#7bf0a0" />
                  </div>
                  <div>
                    <div className="mb-3 text-[10px] text-slate-400">Стартовое оружие</div>
                    <div className="mb-5 flex gap-3">
                      {hero.weapons.map((w) => w && (
                        <div key={w} className="flex h-14 min-w-16 items-center justify-center border-2 border-slate-600 bg-black/40 px-2">
                          <Sprite id={`w_${w}`} size={3} />
                        </div>
                      ))}
                    </div>
                    <div className="mb-1 text-[10px] text-green-300">✦ {hero.skillName} <span className="text-slate-500">({hero.skillCd}с)</span></div>
                    <p className="text-[9px] leading-5 text-slate-300">{hero.skillDesc}</p>
                  </div>
                </div>

                <div className="mt-8 flex justify-center">
                  <button className="px-btn menu-btn menu-btn-primary text-sm" onClick={start}>▶ В путь</button>
                </div>
              </div>
            )}

            {view === 'arsenal' && (
              <div className="w-full">
                <p className="mb-4 text-center text-[9px] leading-5 text-slate-400">{WEAPONS.length} видов оружия: стволы, магия, холодное. Редкое оружие выпадает из сундуков.</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {WEAPONS.map((w) => (
                    <div key={w.id} className="px-panel px-tile flex flex-col items-center p-3" style={{ borderColor: RARITY_COLORS[w.rarity] }}>
                      <div className="flex h-14 items-center justify-center"><Sprite id={`w_${w.id}`} size={w.id === 'sniper' || w.id === 'railgun' || w.id === 'katana' || w.id === 'rifle' ? 3 : 4} /></div>
                      <div className="mt-2 text-center text-[9px] leading-4" style={{ color: RARITY_COLORS[w.rarity] }}>{w.name}</div>
                      <div className="mt-1 text-[7px] text-slate-500">{RARITY_NAMES[w.rarity]}</div>
                      <div className="mt-2 text-center text-[8px] leading-4 text-slate-400">{w.desc}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {view === 'help' && (
              <div className="px-panel mx-auto w-full max-w-2xl p-5 text-[10px] leading-6 text-slate-200">
                <p className="mb-3 text-yellow-200">Управление</p>
                <ul className="mb-5 space-y-1">
                  <li><b className="text-white">WASD / стрелки</b> — движение</li>
                  <li><b className="text-white">Мышь</b> — прицел, <b className="text-white">ЛКМ</b> — огонь (удерживайте)</li>
                  <li><b className="text-white">ПРОБЕЛ</b> — умение героя</li>
                  <li><b className="text-white">Q / ПКМ / колесо</b> — сменить оружие</li>
                  <li><b className="text-white">E</b> — открыть сундук, взять оружие, войти в портал</li>
                  <li><b className="text-white">Esc</b> — пауза, <b className="text-white">M</b> — звук</li>
                  <li>На телефоне: левый палец — ход, правый — прицел и стрельба</li>
                </ul>
                <p className="mb-3 text-yellow-200">Как выжить</p>
                <ul className="space-y-2 text-slate-300">
                  <li>• Двери комнат закрываются, пока вы не победите все волны.</li>
                  <li>• Каждый выстрел тратит энергию (синие шары от врагов). Пистолет и холодное оружие бесплатны.</li>
                  <li>• Броня восстанавливается, если не получать урон. Здоровье — только сердцами.</li>
                  <li>• Меч и топор отбивают вражеские пули. Бочки взрываются!</li>
                  <li>• Лук и рельсотрон нужно заряжать: держите ЛКМ, отпустите для выстрела.</li>
                  <li>• В конце этажа — босс. После победы выбирайте награду и прыгайте в портал.</li>
                  <li>• <b className="text-white">Серия убийств</b>: убивайте врагов подряд (пауза не больше 3 секунд) — монеты за убийства растут до x4, а за рубеж x5, x10, x15… звучит фанфары.</li>
                  <li>• Комната зачищена — вся оставшаяся добыча сама летит к вам. Стрелка у края экрана показывает путь к порталу или боссу.</li>
                  <li>• Музыка подстраивается под бой и боссов. Новое оружие: <b className="text-white">Коса</b> — дуга в 215°, косит толпу.</li>
                </ul>
              </div>
            )}

            {view === 'settings' && <SettingsPanel onBack={() => go('title')} backLabel="← В меню" inline />}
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
      <h2 className="mb-4 text-center text-base text-yellow-200 sm:text-lg">НАСТРОЙКИ</h2>

      <Section title="Звук">
        <Toggle label="Звук" on={!s.muted} onChange={(on) => applySettings({ muted: !on })} />
        <Slider label="Эффекты" value={s.sfxVol} onChange={(v) => applySettings({ sfxVol: v })} onRelease={() => sfx('pick', 0.8)} display={pct(s.sfxVol)} />
        <Slider label="Музыка" value={s.musicVol} onChange={(v) => applySettings({ musicVol: v })} display={pct(s.musicVol)} />
      </Section>

      <Section title="Картинка">
        <Slider label="Тряска экрана" value={s.shake} onChange={(v) => applySettings({ shake: v })} display={s.shake === 0 ? 'выкл' : pct(s.shake)} />
        <Slider label="Частицы" value={s.particles} onChange={(v) => applySettings({ particles: v })} display={s.particles === 0 ? 'выкл' : pct(s.particles)} />
        <Toggle label="Освещение" on={s.lighting} onChange={(on) => applySettings({ lighting: on })} />
        <Toggle label="Числа урона" on={s.dmgNumbers} onChange={(on) => applySettings({ dmgNumbers: on })} />
        <Toggle label="Счётчик FPS" on={s.fps} onChange={(on) => applySettings({ fps: on })} />
        <Row label="Полный экран"><button className={`opt-toggle ${fs ? 'on' : ''}`} onClick={toggleFs}>{fs ? 'ВКЛ' : 'ВЫКЛ'}</button></Row>
      </Section>

      <Section title="Удобство">
        <Toggle label="Подсказки E" on={s.hints} onChange={(on) => applySettings({ hints: on })} />
        <Toggle label="Стрелка к цели" on={s.arrow} onChange={(on) => applySettings({ arrow: on })} />
      </Section>

      <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        <button className="px-btn alt text-[10px]" onClick={() => { resetSettings(); sfx('click'); }}>Сбросить</button>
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
        <button className={`opt-toggle ${on ? 'on' : ''}`} onClick={() => { onChange(!on); sfx('click', 0.6); }}>{on ? 'ВКЛ' : 'ВЫКЛ'}</button>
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

function Overlay({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <div className={`absolute inset-0 z-20 flex items-center justify-center ${dark ? 'bg-black/70' : 'bg-black/55'}`} style={{ cursor: 'default' }}>
      {children}
    </div>
  );
}

function Stat({ label, v, max, color }: { label: string; v: number; max: number; color: string }) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <div className="w-20 text-[8px] text-slate-400">{label}</div>
      <div className="h-3 flex-1 border-2 border-black bg-black/50">
        <div style={{ width: `${Math.min(100, (v / max) * 100)}%`, background: color }} className="h-full" />
      </div>
      <div className="w-8 text-right text-[8px] text-slate-300">{v}</div>
    </div>
  );
}

function StatsTable({ s }: { s: Stats }) {
  const rows: [string, string][] = [
    ['Этаж', String(s.floor)],
    ['Убито врагов', String(s.kills)],
    ['Монеты', String(s.coins)],
    ['Лучшая серия', `x${s.streak}`],
    ['Время', fmtTime(s.time)],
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
