// Экран лобби: комната на канвасе + диалоги с жителями поверх неё
import { useEffect, useRef, useState } from 'react';
import { HEROES } from './game/heroes';
import { WEAPONS, RARITY_COLORS, RARITY_NAMES } from './game/weapons';
import { LobbyScene, LOBBY_LABELS, type Spot } from './game/lobby';
import { sfx } from './game/audio';
import { COMPANIONS } from './game/companions';
import {
  NPCS, QUESTS, WEAPON_PRICES, buyHero, buyWeapon, buyCompanion, buyCosmetic, toggleCosmetic, cosmeticList, claimQuest, questDone, setLoadout, setCompanion,
  type Meta, type Result, type Totals,
} from './game/meta';
import { Overlay, Sprite, Stat } from './ui';

type Dialog = 'elder' | 'merchant' | 'smith' | null;

export function LobbyScreen({ meta, setMeta, onStart, onMenu, startFloor, maxFloor, setStartFloor }: {
  meta: Meta;
  setMeta: (f: (m: Meta) => Meta) => void;
  onStart: () => void;
  onMenu: () => void;
  startFloor: number;
  maxFloor: number;
  setStartFloor: (n: number) => void;
}) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<LobbyScene | null>(null);
  const startRef = useRef(onStart);
  startRef.current = onStart;
  const [near, setNear] = useState<Spot['id'] | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  // подписи поверх канваса: позиции обновляются напрямую в DOM, без перерисовки React
  const promptRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<HTMLDivElement[]>([]);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const scene = new LobbyScene(cv, {
      onInteract: (id) => {
        if (id === 'portal') { sfx('portal'); startRef.current(); }
        else { sfx('click', 0.6); setDialog(id); setNote(null); }
      },
      onNear: (id) => setNear(id),
      onFrame: (f) => {
        const p = promptRef.current;
        if (p) {
          if (f.prompt) {
            if (p.textContent !== f.prompt.text) p.textContent = f.prompt.text;
            p.style.display = 'block';
            p.style.transform = `translate(${Math.round(f.prompt.x)}px, ${Math.round(f.prompt.y)}px) translate(-50%, 0)`;
          } else p.style.display = 'none';
        }
        f.labels.forEach((l, i) => {
          const el = labelRefs.current[i];
          if (el) el.style.transform = `translate(${Math.round(l.x)}px, ${Math.round(l.y)}px) translate(-50%, -100%)`;
        });
      },
    }, meta.loadout.hero, meta.loadout.companion);
    scene.start();
    sceneRef.current = scene;
    return () => { scene.stop(); sceneRef.current = null; };
    // сцену создаём один раз; дальше её обновляем через setLoadout
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { sceneRef.current?.setLoadout(meta.loadout.hero, meta.loadout.companion); }, [meta.loadout.hero, meta.loadout.companion]);
  // пока открыт диалог, герой не ходит и не реагирует на E
  useEffect(() => { sceneRef.current?.setEnabled(dialog === null); }, [dialog]);

  // Esc: закрыть диалог, а если его нет — вернуться в меню
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (dialog) setDialog(null); else onMenu();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, onMenu]);

  const act = (r: Result) => {
    if (r.ok) { setMeta(() => r.meta); setNote({ text: r.msg, ok: true }); sfx('pick'); }
    else { setNote({ text: r.error, ok: false }); sfx('click', 0.5); }
  };

  const hero = HEROES.find((h) => h.id === meta.loadout.hero) ?? HEROES[0];
  const comp = COMPANIONS.find((c) => c.id === meta.loadout.companion);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0b0814]">
      {/* сцена сама подгоняет размер канваса под окно и масштаб пикселей, как в подземелье */}
      <canvas ref={cvRef} className="pixelated absolute left-0 top-0" />
      {/* подсказка и подписи: HTML, размер в экранных пикселях, а не в пикселях мира */}
      <div ref={promptRef} className="pointer-events-none absolute left-0 top-0 hidden whitespace-nowrap border-2 border-[#ffc83d] bg-[#14172a] px-2 py-1 text-[9px] text-[#fff7c2]" style={{ fontFamily: '"Press Start 2P", monospace' }} />
      {LOBBY_LABELS.map((l, i) => (
        <div
          key={l.text}
          ref={(el) => { if (el) labelRefs.current[i] = el; }}
          className="pointer-events-none absolute left-0 top-0 whitespace-nowrap text-[9px]"
          style={{ color: l.color, fontFamily: '"Press Start 2P", monospace', textShadow: '2px 2px 0 #000' }}
        >{l.text}</div>
      ))}

      {/* верхняя панель: кошельки и кнопка выхода */}
      <div className="absolute left-3 right-3 top-3 z-10 flex items-start justify-between gap-2">
        <button className="px-btn alt text-[9px]" onClick={onMenu}>← Меню</button>
        <div className="flex gap-2">
          {maxFloor > 1 && (
            <div className="px-panel flex items-center gap-2 px-3 py-2 text-[9px] text-slate-200">
              Старт: этаж
              <button className="px-btn alt text-[9px]" disabled={startFloor <= 1} onClick={() => { setStartFloor(startFloor - 1); sfx('click', 0.5); }}>◀</button>
              <span className="min-w-[1.5em] text-center text-yellow-100">{startFloor}</span>
              <button className="px-btn alt text-[9px]" disabled={startFloor >= maxFloor} onClick={() => { setStartFloor(startFloor + 1); sfx('click', 0.5); }}>▶</button>
            </div>
          )}
          <div className="px-panel wallet flex items-center gap-2 px-3 py-2 text-[10px] text-yellow-100">🪙 <span>{meta.wallet}</span></div>
          <div className="px-panel flex items-center gap-2 border-[#5ef2ff] px-3 py-2 text-[10px] text-cyan-100">💎 <span>{meta.gems}</span></div>
        </div>
      </div>

      <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 text-[8px] text-slate-300">
        <span className="bg-black/50 px-2 py-1">WASD — ходить · E или клик — поговорить · Esc — меню</span>
        <span className="bg-black/50 px-2 py-1">{hero.name}{comp ? ` · ${comp.name}` : ''}</span>
      </div>

      {dialog && (
        <Overlay>
          <div className="px-panel pop max-h-[92vh] w-[760px] max-w-[96vw] overflow-y-auto p-5" style={{ cursor: 'default' }}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="text-[11px] text-yellow-200">
                {dialog === 'elder' ? NPCS[0].name : dialog === 'merchant' ? NPCS[1].name : 'Снаряжение'}
              </div>
              <button className="px-btn alt text-[9px]" onClick={() => setDialog(null)}>✕ Закрыть</button>
            </div>
            {note && <div className={`mb-3 text-center text-[9px] ${note.ok ? 'text-green-300' : 'text-red-300'}`}>{note.text}</div>}
            {dialog === 'elder' && <QuestsPanel meta={meta} act={act} />}
            {dialog === 'merchant' && <ShopPanel meta={meta} act={act} />}
            {dialog === 'smith' && <LoadoutPanel meta={meta} setMeta={setMeta} />}
          </div>
        </Overlay>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ квесты Старейшины и Торговки
function QuestsPanel({ meta, act }: { meta: Meta; act: (r: Result) => void }) {
  return (
    <div>
      <p className="mb-4 text-center text-[9px] leading-5 text-slate-300">{NPCS[0].greet}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {QUESTS.filter((q) => q.npc === 'elder').map((q) => <QuestCard key={q.id} q={q} t={meta.totals} claimed={meta.claimed.includes(q.id)} onClaim={() => act(claimQuest(meta, q.id))} />)}
      </div>
      <p className="mb-3 mt-6 text-center text-[10px] text-orange-300">От Торговки Ивы</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {QUESTS.filter((q) => q.npc === 'merchant').map((q) => <QuestCard key={q.id} q={q} t={meta.totals} claimed={meta.claimed.includes(q.id)} onClaim={() => act(claimQuest(meta, q.id))} />)}
      </div>
    </div>
  );
}

function QuestCard({ q, t, claimed, onClaim }: { q: { id: string; title: string; desc: string; goal: number; reward: number; gems?: number; progress: (t: Totals) => number }; t: Totals; claimed: boolean; onClaim: () => void }) {
  const cur = Math.min(q.goal, q.progress(t));
  const done = cur >= q.goal;
  return (
    <div className="px-panel flex flex-col gap-2 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[10px] text-yellow-100">{q.title}</div>
        <div className="text-right text-[8px] text-orange-300">+{q.reward} 🪙{q.gems ? ` +${q.gems} 💎` : ''}</div>
      </div>
      <p className="text-[8px] leading-4 text-slate-300">{q.desc}</p>
      <div className="h-3 border-2 border-black bg-black/50">
        <div className="h-full bg-yellow-300" style={{ width: `${(cur / q.goal) * 100}%` }} />
      </div>
      <div className="flex items-center justify-between">
        <span className="text-[8px] text-slate-400">{cur} / {q.goal}</span>
        {claimed
          ? <span className="text-[8px] text-slate-500">получено ✓</span>
          : <button disabled={!done} onClick={onClaim} className={`border-2 px-2 py-1 text-[8px] ${done ? 'border-yellow-300 bg-[#2a6a4a] text-white hover:brightness-110' : 'border-slate-600 text-slate-500'}`}>{done ? 'Забрать' : 'в процессе'}</button>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ магазин Торговки: монеты и кристаллы
function ShopPanel({ meta, act }: { meta: Meta; act: (r: Result) => void }) {
  const [tab, setTab] = useState<'goods' | 'companions' | 'cosmetics'>('goods');
  return (
    <div>
      <p className="mb-4 text-center text-[9px] leading-5 text-slate-300">{NPCS[1].greet}</p>
      <div className="mb-5 flex justify-center gap-2">
        <button onClick={() => setTab('goods')} className={`border-2 px-3 py-2 text-[9px] ${tab === 'goods' ? 'border-yellow-300 bg-[#2a2f55] text-yellow-200' : 'border-slate-600 text-slate-400'}`}>Бойцы и оружие · 🪙</button>
        <button onClick={() => setTab('companions')} className={`border-2 px-3 py-2 text-[9px] ${tab === 'companions' ? 'border-[#5ef2ff] bg-[#2a2f55] text-cyan-100' : 'border-slate-600 text-slate-400'}`}>Компаньоны · 💎</button>
        <button onClick={() => setTab('cosmetics')} className={`border-2 px-3 py-2 text-[9px] ${tab === 'cosmetics' ? 'border-fuchsia-300 bg-[#2a2f55] text-fuchsia-100' : 'border-slate-600 text-slate-400'}`}>Косметика · 🔶</button>
      </div>

      {tab === 'goods' && (
        <>
          <div className="mb-3 text-[10px] text-orange-300">Бойцы</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {HEROES.map((h) => {
              const owned = meta.heroes.includes(h.id);
              return (
                <div key={h.id} className="px-panel flex flex-col items-center p-3">
                  <div className="flex h-[88px] items-end justify-center"><Sprite id={`h_${h.id}`} size={4} /></div>
                  <div className="mt-2 text-[10px] text-yellow-100">{h.name}</div>
                  <div className="mt-1 text-[8px] text-slate-400">{h.title}</div>
                  <div className="mt-1 min-h-[24px] text-center text-[7px] leading-3 text-slate-400">{h.skillName}: {h.skillDesc}</div>
                  <button disabled={owned} onClick={() => act(buyHero(meta, h.id))}
                    className={`mt-2 w-full border-2 px-2 py-1 text-[8px] ${owned ? 'border-slate-700 text-slate-500' : meta.wallet >= (h.price ?? 0) ? 'border-yellow-300 bg-[#2a6a4a] text-white hover:brightness-110' : 'border-slate-600 text-slate-500'}`}>
                    {owned ? 'куплен' : `${h.price ?? 0} 🪙`}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mb-3 mt-8 text-[10px] text-orange-300">Оружие (второй слот в походе; эти модели есть только здесь)</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {WEAPONS.filter((w) => WEAPON_PRICES[w.id] !== undefined).map((w) => {
              const owned = meta.weapons.includes(w.id);
              const price = WEAPON_PRICES[w.id];
              return (
                <div key={w.id} className="px-panel flex flex-col items-center p-3" style={{ borderColor: RARITY_COLORS[w.rarity] }}>
                  <div className="flex h-14 items-center justify-center"><Sprite id={`w_${w.id}`} size={3} /></div>
                  <div className="mt-2 text-center text-[9px] leading-4" style={{ color: RARITY_COLORS[w.rarity] }}>{w.name}</div>
                  <div className="mt-1 text-[7px] text-slate-500">{RARITY_NAMES[w.rarity]}</div>
                  <div className="mt-2 text-center text-[7px] leading-3 text-slate-400">{w.desc}</div>
                  <button disabled={owned} onClick={() => act(buyWeapon(meta, w.id))}
                    className={`mt-3 w-full border-2 px-2 py-1 text-[8px] ${owned ? 'border-slate-700 text-slate-500' : meta.wallet >= price ? 'border-yellow-300 bg-[#2a6a4a] text-white hover:brightness-110' : 'border-slate-600 text-slate-500'}`}>
                    {owned ? 'куплено' : `${price} 🪙`}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {tab === 'cosmetics' && (
        <>
          <p className="mb-3 text-center text-[9px] leading-5 text-fuchsia-100">Искры 🔶: {meta.sparks}. След героя и цвет пуль. Не влияет на бой. Получаются за испытания в походе.</p>
          {(['trail', 'tracer'] as const).map((kind) => (
            <div key={kind} className="mb-5">
              <div className="mb-2 text-[10px] text-fuchsia-200">{kind === 'trail' ? 'След героя' : 'Трассер пуль'}</div>
              <div className="grid gap-3 sm:grid-cols-3">
                {cosmeticList(kind).map((c) => {
                  const owned = meta.cosmetics.includes(c.id);
                  const worn = kind === 'trail' ? meta.loadout.trail === c.id : meta.loadout.tracer === c.id;
                  const swatch = c.color === 'rainbow' ? 'linear-gradient(90deg,#ff5a5a,#ffd23f,#7bff8a,#5ef2ff,#8a66d8,#ff5ac8)' : c.color;
                  return (
                    <div key={c.id} className="px-panel flex flex-col items-center p-3" style={{ borderColor: '#f0a6ff' }}>
                      <div className="h-3 w-full" style={{ background: swatch }} />
                      <div className="mt-3 text-center text-[9px] text-fuchsia-100">{c.name}</div>
                      <div className="mt-2 min-h-[30px] text-center text-[7px] leading-3 text-slate-300">{c.desc}</div>
                      {!owned ? (
                        <button onClick={() => act(buyCosmetic(meta, c.id))}
                          className={`mt-3 w-full border-2 px-2 py-1 text-[8px] ${meta.sparks >= c.price ? 'border-fuchsia-300 bg-[#4a1d5a] text-white hover:brightness-110' : 'border-slate-600 text-slate-500'}`}>
                          {c.price} 🔶
                        </button>
                      ) : (
                        <button onClick={() => act(toggleCosmetic(meta, c.id))}
                          className={`mt-3 w-full border-2 px-2 py-1 text-[8px] ${worn ? 'border-yellow-300 text-yellow-200' : 'border-slate-500 text-slate-200 hover:brightness-110'}`}>
                          {worn ? 'надето · снять' : 'надеть'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </>
      )}

      {tab === 'companions' && (
        <>
          <p className="mb-4 text-center text-[9px] leading-5 text-cyan-100">Компаньоны летают за героем и дают бонус. Кристаллы 💎 дают за боссов и победы. Выбрать спутника — у сундука снаряжения.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {COMPANIONS.map((c) => {
              const owned = meta.companions.includes(c.id);
              return (
                <div key={c.id} className="px-panel flex flex-col items-center p-3" style={{ borderColor: '#5ef2ff' }}>
                  <div className="flex h-14 items-center justify-center"><Sprite id={`c_${c.id}`} size={4} /></div>
                  <div className="mt-2 text-center text-[9px] text-cyan-100">{c.name}</div>
                  <div className="mt-2 min-h-[30px] text-center text-[7px] leading-3 text-slate-300">{c.desc}</div>
                  <button disabled={owned} onClick={() => act(buyCompanion(meta, c.id))}
                    className={`mt-3 w-full border-2 px-2 py-1 text-[8px] ${owned ? 'border-slate-700 text-slate-500' : meta.gems >= c.price ? 'border-[#5ef2ff] bg-[#1d4a5a] text-white hover:brightness-110' : 'border-slate-600 text-slate-500'}`}>
                    {owned ? 'куплен' : `${c.price} 💎`}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ снаряжение: боец, второй слот, компаньон
function LoadoutPanel({ meta, setMeta }: { meta: Meta; setMeta: (f: (m: Meta) => Meta) => void }) {
  const hero = HEROES.find((h) => h.id === meta.loadout.hero) ?? HEROES[0];
  return (
    <div>
      <div className="mb-3 text-[10px] text-orange-300">Боец</div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {HEROES.map((h) => {
          const owned = meta.heroes.includes(h.id);
          const sel = meta.loadout.hero === h.id;
          return (
            <button key={h.id} disabled={!owned} onClick={() => { setMeta((m) => setLoadout(m, h.id, m.loadout.weapon)); sfx('swap'); }}
              className={`px-panel px-tile flex flex-col items-center p-3 ${sel ? '!border-yellow-300' : owned ? 'opacity-80' : 'opacity-40 grayscale'}`}>
              <div className="flex h-[88px] items-end justify-center"><Sprite id={`h_${h.id}`} size={4} className={sel ? 'floaty' : ''} /></div>
              <div className="mt-3 text-xs text-yellow-100">{h.name}</div>
              <div className="mt-1 text-[8px] text-slate-400">{h.title}</div>
              {!owned && <div className="mt-2 text-[7px] text-orange-300">купить у Ивы: {h.price} 🪙</div>}
            </button>
          );
        })}
      </div>

      <div className="px-panel mt-6 grid gap-4 p-4 sm:grid-cols-2">
        <div>
          <div className="mb-2 text-sm text-yellow-200">{hero.name} — {hero.title}</div>
          <p className="mb-3 text-[9px] leading-5 text-slate-300">{hero.desc}</p>
          <Stat label="Здоровье" v={hero.hp} max={8} color="#e0463f" />
          <Stat label="Броня" v={hero.armor} max={8} color="#9fb3d1" />
          <Stat label="Энергия" v={hero.energy} max={300} color="#4aa8ff" />
          <Stat label="Скорость" v={hero.speed} max={100} color="#7bf0a0" />
          <div className="mt-3 text-[9px] text-green-300">✦ {hero.skillName} <span className="text-slate-500">({hero.skillCd}с)</span></div>
          <p className="mt-1 text-[8px] leading-4 text-slate-300">{hero.skillDesc}</p>
        </div>
        <div>
          <div className="mb-2 text-[10px] text-slate-400">Второе оружие</div>
          <div className="mb-5 grid grid-cols-3 gap-2">
            <button onClick={() => { setMeta((m) => setLoadout(m, m.loadout.hero, null)); sfx('click'); }}
              className={`px-panel px-tile p-2 text-[7px] ${meta.loadout.weapon === null ? '!border-yellow-300' : 'opacity-80'}`}>
              стандартное<br /><span className="text-slate-500">{WEAPONS.find((w) => w.id === hero.weapons[1])?.name ?? '—'}</span>
            </button>
            {meta.weapons.map((id) => {
              const w = WEAPONS.find((x) => x.id === id);
              if (!w) return null;
              const sel = meta.loadout.weapon === id;
              return (
                <button key={id} onClick={() => { setMeta((m) => setLoadout(m, m.loadout.hero, id)); sfx('swap'); }}
                  className={`px-panel px-tile flex flex-col items-center p-2 ${sel ? '!border-yellow-300' : 'opacity-80'}`}>
                  <Sprite id={`w_${id}`} size={2} />
                  <span className="mt-1 text-center text-[7px]" style={{ color: RARITY_COLORS[w.rarity] }}>{w.name}</span>
                </button>
              );
            })}
          </div>
          {meta.weapons.length === 0 && <p className="mb-4 text-[8px] leading-4 text-slate-500">Купите оружие у Торговки Ивы — оно появится здесь.</p>}

          <div className="mb-2 text-[10px] text-slate-400">Компаньон</div>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => { setMeta((m) => setCompanion(m, null)); sfx('click'); }}
              className={`px-panel px-tile p-2 text-[7px] ${meta.loadout.companion === null ? '!border-yellow-300' : 'opacity-80'}`}>без компаньона</button>
            {meta.companions.map((id) => {
              const c = COMPANIONS.find((x) => x.id === id);
              if (!c) return null;
              const sel = meta.loadout.companion === id;
              return (
                <button key={id} onClick={() => { setMeta((m) => setCompanion(m, id)); sfx('swap'); }}
                  className={`px-panel px-tile flex flex-col items-center p-2 ${sel ? '!border-[#5ef2ff]' : 'opacity-80'}`}>
                  <Sprite id={`c_${id}`} size={2} />
                  <span className="mt-1 text-center text-[7px] text-cyan-100">{c.name}</span>
                  <span className="text-center text-[6px] leading-3 text-slate-400">{c.desc}</span>
                </button>
              );
            })}
          </div>
          {meta.companions.length === 0 && <p className="mt-3 text-[8px] leading-4 text-slate-500">Компаньонов покупают за 💎 у Торговки Ивы (вкладка «Компаньоны»).</p>}
        </div>
      </div>
    </div>
  );
}

