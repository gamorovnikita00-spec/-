// Экран лобби: комната на канвасе + диалоги с жителями поверх неё
import { useEffect, useRef, useState } from 'react';
import { HEROES } from './game/heroes';
import { WEAPONS, RARITY_COLORS, RARITY_NAMES } from './game/weapons';
import { LobbyScene, LOBBY_LABELS, type Spot } from './game/lobby';
import { sfx } from './game/audio';
import { t } from './game/i18n';
import { COMPANIONS } from './game/companions';
import {
  NPCS, QUESTS, WEAPON_PRICES, buyHero, buyWeapon, buyCompanion, buyCosmetic, toggleCosmetic, cosmeticList, claimQuest, questDone, setLoadout, setCompanion,
  type Meta, type Result, type Totals,
} from './game/meta';
import { RARITIES, RARITY_BY_ID, CHEST_POOL, CHEST_PRICE } from './game/rarity';
import type { HeroDef } from './game/types';
import { WHEEL_PRIZES, wheelReadyIn, formatWait } from './game/wheel';
import { openChest, spinWheel } from './game/meta';
import { Overlay, Snow, Sprite, Stat } from './ui';
import { AdminPanel } from './game/AdminPanel';
import { CoinIcon, SparkIcon } from './game/icons';
import type { WheelPrize } from './game/wheel';

type Dialog = 'elder' | 'merchant' | 'smith' | 'chest' | 'wheel' | null;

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
      <Snow />
      <AdminPanel meta={meta} setMeta={setMeta} />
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
        <button className="px-btn alt text-[9px]" onClick={onMenu}>{t('← Меню')}</button>
        <div className="flex gap-2">
          {maxFloor > 1 && (
            <div className="px-panel flex items-center gap-2 px-3 py-2 text-[9px] text-slate-200">
              {t('Старт: этаж')}
              <button className="px-btn alt text-[9px]" disabled={startFloor <= 1} onClick={() => { setStartFloor(startFloor - 1); sfx('click', 0.5); }}>◀</button>
              <span className="min-w-[1.5em] text-center text-yellow-100">{startFloor}</span>
              <button className="px-btn alt text-[9px]" disabled={startFloor >= maxFloor} onClick={() => { setStartFloor(startFloor + 1); sfx('click', 0.5); }}>▶</button>
            </div>
          )}
          <div className="px-panel wallet flex items-center gap-2 px-3 py-2 text-[10px] text-yellow-100"><CoinIcon size={16} /> <span>{meta.wallet}</span></div>
          <div className="px-panel flex items-center gap-2 border-[#5ef2ff] px-3 py-2 text-[10px] text-cyan-100">💎 <span>{meta.gems}</span></div>
        </div>
      </div>

      <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 text-[8px] text-slate-300">
        <span className="bg-black/50 px-2 py-1">{t('WASD — ходить · E или клик — поговорить · Esc — меню')}</span>
        <span className="bg-black/50 px-2 py-1">{t(hero.name)}{comp ? ` · ${t(comp.name)}` : ''}</span>
      </div>

      {dialog && (
        <Overlay>
          <div className="px-panel pop max-h-[92vh] w-[760px] max-w-[96vw] overflow-y-auto p-5" style={{ cursor: 'default' }}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="text-[11px] text-yellow-200">
                {dialog === 'elder' ? t(NPCS[0].name) : dialog === 'merchant' ? t(NPCS[1].name) : dialog === 'chest' ? t('Сундуки с бойцами') : dialog === 'wheel' ? t('Колесо фортуны') : t('Снаряжение')}
              </div>
              <button className="px-btn alt text-[9px]" onClick={() => setDialog(null)}>{t('✕ Закрыть')}</button>
            </div>
            {note && <div className={`mb-3 text-center text-[9px] ${note.ok ? 'text-green-300' : 'text-red-300'}`}>{note.text}</div>}
            {dialog === 'elder' && <QuestsPanel meta={meta} act={act} />}
            {dialog === 'merchant' && <ShopPanel meta={meta} act={act} />}
            {dialog === 'smith' && <LoadoutPanel meta={meta} setMeta={setMeta} />}
            {dialog === 'chest' && <ChestPanel meta={meta} act={act} />}
            {dialog === 'wheel' && <WheelPanel meta={meta} act={act} />}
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
      <p className="mb-4 text-center text-[9px] leading-5 text-slate-300">{t(NPCS[0].greet)}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {QUESTS.filter((q) => q.npc === 'elder').map((q) => <QuestCard key={q.id} q={q} t={meta.totals} claimed={meta.claimed.includes(q.id)} onClaim={() => act(claimQuest(meta, q.id))} />)}
      </div>
      <p className="mb-3 mt-6 text-center text-[10px] text-orange-300">{t('От Торговки Ивы')}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {QUESTS.filter((q) => q.npc === 'merchant').map((q) => <QuestCard key={q.id} q={q} t={meta.totals} claimed={meta.claimed.includes(q.id)} onClaim={() => act(claimQuest(meta, q.id))} />)}
      </div>
    </div>
  );
}

function QuestCard({ q, t: totals, claimed, onClaim }: { q: { id: string; title: string; desc: string; goal: number; reward: number; gems?: number; progress: (t: Totals) => number }; t: Totals; claimed: boolean; onClaim: () => void }) {
  const cur = Math.min(q.goal, q.progress(totals));
  const done = cur >= q.goal;
  return (
    <div className="px-panel flex flex-col gap-2 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[10px] text-yellow-100">{t(q.title)}</div>
        <div className="text-right text-[8px] text-orange-300">+{q.reward} <CoinIcon size={10} />{q.gems ? ` +${q.gems} 💎` : ''}</div>
      </div>
      <p className="text-[8px] leading-4 text-slate-300">{t(q.desc)}</p>
      <div className="h-3 border-2 border-black bg-black/50">
        <div className="h-full bg-yellow-300" style={{ width: `${(cur / q.goal) * 100}%` }} />
      </div>
      <div className="flex items-center justify-between">
        <span className="text-[8px] text-slate-400">{cur} / {q.goal}</span>
        {claimed
          ? <span className="text-[8px] text-slate-500">{t('получено ✓')}</span>
          : <button disabled={!done} onClick={onClaim} className={`border-2 px-2 py-1 text-[8px] ${done ? 'border-yellow-300 bg-[#2a6a4a] text-white hover:brightness-110' : 'border-slate-600 text-slate-500'}`}>{done ? t('Забрать') : t('в процессе')}</button>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ магазин Торговки: монеты и кристаллы
function ShopPanel({ meta, act }: { meta: Meta; act: (r: Result) => void }) {
  const [tab, setTab] = useState<'goods' | 'companions' | 'cosmetics'>('goods');
  return (
    <div>
      <p className="mb-4 text-center text-[9px] leading-5 text-slate-300">{t(NPCS[1].greet)}</p>
      <div className="mb-5 flex justify-center gap-2">
        <button onClick={() => setTab('goods')} className={`border-2 px-3 py-2 text-[9px] ${tab === 'goods' ? 'border-yellow-300 bg-[#2a2f55] text-yellow-200' : 'border-slate-600 text-slate-400'}`}>{t('Бойцы и оружие · 🪙')}</button>
        <button onClick={() => setTab('companions')} className={`border-2 px-3 py-2 text-[9px] ${tab === 'companions' ? 'border-[#5ef2ff] bg-[#2a2f55] text-cyan-100' : 'border-slate-600 text-slate-400'}`}>{t('Компаньоны · 💎')}</button>
        <button onClick={() => setTab('cosmetics')} className={`border-2 px-3 py-2 text-[9px] ${tab === 'cosmetics' ? 'border-fuchsia-300 bg-[#2a2f55] text-fuchsia-100' : 'border-slate-600 text-slate-400'}`}>{t('Косметика · 🔶')}</button>
      </div>

      {tab === 'goods' && (
        <>
          <div className="mb-3 text-[10px] text-orange-300">{t('Бойцы')}</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {HEROES.filter((h) => h.source === 'shop').map((h) => {
              const owned = meta.heroes.includes(h.id);
              return (
                <div key={h.id} className="px-panel flex flex-col items-center p-3">
                  <div className="flex h-[88px] items-end justify-center"><Sprite id={`h_${h.id}`} size={4} /></div>
                  <div className="mt-2 text-[10px] text-yellow-100">{t(h.name)}</div>
                  <div className="mt-1 text-[8px] text-slate-400">{t(h.title)}</div>
                  <RarityTag rarity={h.rarity} />
                  <div className="mt-1 min-h-[24px] text-center text-[7px] leading-3 text-slate-400">{t(h.skillName)}: {t(h.skillDesc)}</div>
                  <button disabled={owned} onClick={() => act(buyHero(meta, h.id))}
                    className={`mt-2 w-full border-2 px-2 py-1 text-[8px] ${owned ? 'border-slate-700 text-slate-500' : meta.wallet >= (h.price ?? 0) ? 'border-yellow-300 bg-[#2a6a4a] text-white hover:brightness-110' : 'border-slate-600 text-slate-500'}`}>
                    {owned ? t('куплен') : <>{h.price ?? 0} <CoinIcon size={10} /></>}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mb-3 mt-8 text-[10px] text-orange-300">{t('Оружие (второй слот в походе; эти модели есть только здесь)')}</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {WEAPONS.filter((w) => WEAPON_PRICES[w.id] !== undefined).map((w) => {
              const owned = meta.weapons.includes(w.id);
              const price = WEAPON_PRICES[w.id];
              return (
                <div key={w.id} className="px-panel flex flex-col items-center p-3" style={{ borderColor: RARITY_COLORS[w.rarity] }}>
                  <div className="flex h-14 items-center justify-center"><Sprite id={`w_${w.id}`} size={3} /></div>
                  <div className="mt-2 text-center text-[9px] leading-4" style={{ color: RARITY_COLORS[w.rarity] }}>{t(w.name)}</div>
                  <div className="mt-1 text-[7px] text-slate-500">{t(RARITY_NAMES[w.rarity])}</div>
                  <div className="mt-2 text-center text-[7px] leading-3 text-slate-400">{t(w.desc)}</div>
                  <button disabled={owned} onClick={() => act(buyWeapon(meta, w.id))}
                    className={`mt-3 w-full border-2 px-2 py-1 text-[8px] ${owned ? 'border-slate-700 text-slate-500' : meta.wallet >= price ? 'border-yellow-300 bg-[#2a6a4a] text-white hover:brightness-110' : 'border-slate-600 text-slate-500'}`}>
                    {owned ? t('куплено') : <>{price} <CoinIcon size={10} /></>}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {tab === 'cosmetics' && (
        <>
          <p className="mb-3 text-center text-[9px] leading-5 text-fuchsia-100">{t('Искры 🔶: {n}. След героя и цвет пуль. Не влияет на бой. Получаются за испытания в походе.', { n: meta.sparks })}</p>
          {(['trail', 'tracer'] as const).map((kind) => (
            <div key={kind} className="mb-5">
              <div className="mb-2 text-[10px] text-fuchsia-200">{kind === 'trail' ? t('След героя') : t('Трассер пуль')}</div>
              <div className="grid gap-3 sm:grid-cols-3">
                {cosmeticList(kind).map((c) => {
                  const owned = meta.cosmetics.includes(c.id);
                  const worn = kind === 'trail' ? meta.loadout.trail === c.id : meta.loadout.tracer === c.id;
                  const swatch = c.color === 'rainbow' ? 'linear-gradient(90deg,#ff5a5a,#ffd23f,#7bff8a,#5ef2ff,#8a66d8,#ff5ac8)' : c.color;
                  return (
                    <div key={c.id} className="px-panel flex flex-col items-center p-3" style={{ borderColor: '#f0a6ff' }}>
                      <div className="h-3 w-full" style={{ background: swatch }} />
                      <div className="mt-3 text-center text-[9px] text-fuchsia-100">{t(c.name)}</div>
                      <div className="mt-2 min-h-[30px] text-center text-[7px] leading-3 text-slate-300">{t(c.desc)}</div>
                      {!owned ? (
                        <button onClick={() => act(buyCosmetic(meta, c.id))}
                          className={`mt-3 w-full border-2 px-2 py-1 text-[8px] ${meta.sparks >= c.price ? 'border-fuchsia-300 bg-[#4a1d5a] text-white hover:brightness-110' : 'border-slate-600 text-slate-500'}`}>
                          {c.price} <SparkIcon size={10} />
                        </button>
                      ) : (
                        <button onClick={() => act(toggleCosmetic(meta, c.id))}
                          className={`mt-3 w-full border-2 px-2 py-1 text-[8px] ${worn ? 'border-yellow-300 text-yellow-200' : 'border-slate-500 text-slate-200 hover:brightness-110'}`}>
                          {worn ? t('надето · снять') : t('надеть')}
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
          <p className="mb-4 text-center text-[9px] leading-5 text-cyan-100">{t('Компаньоны летают за героем и дают бонус. Кристаллы 💎 дают за боссов и победы. Выбрать спутника — у сундука снаряжения.')}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {COMPANIONS.map((c) => {
              const owned = meta.companions.includes(c.id);
              return (
                <div key={c.id} className="px-panel flex flex-col items-center p-3" style={{ borderColor: '#5ef2ff' }}>
                  <div className="flex h-14 items-center justify-center"><Sprite id={`c_${c.id}`} size={4} /></div>
                  <div className="mt-2 text-center text-[9px] text-cyan-100">{t(c.name)}</div>
                  <div className="mt-2 min-h-[30px] text-center text-[7px] leading-3 text-slate-300">{t(c.desc)}</div>
                  <button disabled={owned} onClick={() => act(buyCompanion(meta, c.id))}
                    className={`mt-3 w-full border-2 px-2 py-1 text-[8px] ${owned ? 'border-slate-700 text-slate-500' : meta.gems >= c.price ? 'border-[#5ef2ff] bg-[#1d4a5a] text-white hover:brightness-110' : 'border-slate-600 text-slate-500'}`}>
                    {owned ? t('куплен') : `${c.price} 💎`}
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
      <div className="mb-3 text-[10px] text-orange-300">{t('Боец')}</div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {HEROES.map((h) => {
          const owned = meta.heroes.includes(h.id);
          const sel = meta.loadout.hero === h.id;
          return (
            <button key={h.id} disabled={!owned} onClick={() => { setMeta((m) => setLoadout(m, h.id, m.loadout.weapon)); sfx('swap'); }}
              className={`px-panel px-tile flex flex-col items-center p-3 ${sel ? '!border-yellow-300' : owned ? 'opacity-80' : 'opacity-40 grayscale'}`}>
              <div className="flex h-[88px] items-end justify-center"><Sprite id={`h_${h.id}`} size={4} className={sel ? 'floaty' : ''} /></div>
              <div className="mt-3 text-xs text-yellow-100">{t(h.name)}</div>
              <div className="mt-1 text-[8px] text-slate-400">{t(h.title)}</div>
              <RarityTag rarity={h.rarity} />
              {!owned && <div className="mt-2 text-[7px] text-orange-300">{h.source === 'shop' ? t('купить у Ивы: {n} 🪙', { n: h.price ?? 0 }) : t('выпадает из сундуков')}</div>}
            </button>
          );
        })}
      </div>

      <div className="px-panel mt-6 grid gap-4 p-4 sm:grid-cols-2">
        <div>
          <div className="mb-2 text-sm text-yellow-200">{t(hero.name)} — {t(hero.title)}</div>
          <p className="mb-3 text-[9px] leading-5 text-slate-300">{t(hero.desc)}</p>
          <Stat label={t('Здоровье')} v={hero.hp} max={8} color="#e0463f" />
          <Stat label={t('Броня')} v={hero.armor} max={8} color="#9fb3d1" />
          <Stat label={t('Энергия')} v={hero.energy} max={300} color="#4aa8ff" />
          <Stat label={t('Скорость')} v={hero.speed} max={100} color="#7bf0a0" />
          <div className="mt-3 text-[9px] text-green-300">✦ {t(hero.skillName)} <span className="text-slate-500">({hero.skillCd}{t('с')})</span></div>
          <p className="mt-1 text-[8px] leading-4 text-slate-300">{t(hero.skillDesc)}</p>
        </div>
        <div>
          <div className="mb-2 text-[10px] text-slate-400">{t('Второе оружие')}</div>
          <div className="mb-5 grid grid-cols-3 gap-2">
            <button onClick={() => { setMeta((m) => setLoadout(m, m.loadout.hero, null)); sfx('click'); }}
              className={`px-panel px-tile p-2 text-[7px] ${meta.loadout.weapon === null ? '!border-yellow-300' : 'opacity-80'}`}>
              {t('стандартное')}<br /><span className="text-slate-500">{t(WEAPONS.find((w) => w.id === hero.weapons[1])?.name ?? '—')}</span>
            </button>
            {meta.weapons.map((id) => {
              const w = WEAPONS.find((x) => x.id === id);
              if (!w) return null;
              const sel = meta.loadout.weapon === id;
              return (
                <button key={id} onClick={() => { setMeta((m) => setLoadout(m, m.loadout.hero, id)); sfx('swap'); }}
                  className={`px-panel px-tile flex flex-col items-center p-2 ${sel ? '!border-yellow-300' : 'opacity-80'}`}>
                  <Sprite id={`w_${id}`} size={2} />
                  <span className="mt-1 text-center text-[7px]" style={{ color: RARITY_COLORS[w.rarity] }}>{t(w.name)}</span>
                </button>
              );
            })}
          </div>
          {meta.weapons.length === 0 && <p className="mb-4 text-[8px] leading-4 text-slate-500">{t('Купите оружие у Торговки Ивы — оно появится здесь.')}</p>}

          <div className="mb-2 text-[10px] text-slate-400">{t('Компаньон')}</div>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => { setMeta((m) => setCompanion(m, null)); sfx('click'); }}
              className={`px-panel px-tile p-2 text-[7px] ${meta.loadout.companion === null ? '!border-yellow-300' : 'opacity-80'}`}>{t('без компаньона')}</button>
            {meta.companions.map((id) => {
              const c = COMPANIONS.find((x) => x.id === id);
              if (!c) return null;
              const sel = meta.loadout.companion === id;
              return (
                <button key={id} onClick={() => { setMeta((m) => setCompanion(m, id)); sfx('swap'); }}
                  className={`px-panel px-tile flex flex-col items-center p-2 ${sel ? '!border-[#5ef2ff]' : 'opacity-80'}`}>
                  <Sprite id={`c_${id}`} size={2} />
                  <span className="mt-1 text-center text-[7px] text-cyan-100">{t(c.name)}</span>
                  <span className="text-center text-[6px] leading-3 text-slate-400">{t(c.desc)}</span>
                </button>
              );
            })}
          </div>
          {meta.companions.length === 0 && <p className="mt-3 text-[8px] leading-4 text-slate-500">{t('Компаньонов покупают за 💎 у Торговки Ивы (вкладка «Компаньоны»).')}</p>}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ редкость бойца: цветная подпись
function RarityTag({ rarity }: { rarity: keyof typeof RARITY_BY_ID }) {
  const r = RARITY_BY_ID[rarity];
  return <div className="mt-1 text-[7px]" style={{ color: r.color }}>{t(r.name)}</div>;
}

// ------------------------------------------------------------------ сундуки: бойцы за 🪙, шансы по редкости
// Рулетка: лента с бойцами быстро проезжает мимо маркера и останавливается на выпавшем.
const REEL_ITEMS = 40;   // сколько карточек в ленте
const REEL_STOP = 32;    // на какой карточке остановиться (выпавший боец)
const REEL_CELL = 80;    // ширина карточки, px
const REEL_VIEW = 320;   // ширина окна ленты, px
const REEL_MS = 3200;

function ChestPanel({ meta, act }: { meta: Meta; act: (r: Result) => void }) {
  const [drop, setDrop] = useState<{ heroId: string; rarity: keyof typeof RARITY_BY_ID; refund: number } | null>(null);
  const [opening, setOpening] = useState(false);
  const [reel, setReel] = useState<HeroDef[] | null>(null);
  const [reelGo, setReelGo] = useState(false);
  const can = meta.wallet >= CHEST_PRICE && !opening;
  // лента появляется, потом через короткую паузу начинает двигаться (как у колеса)
  useEffect(() => {
    if (!reel) return;
    setReelGo(false);
    const id = setTimeout(() => setReelGo(true), 30);
    return () => clearTimeout(id);
  }, [reel]);
  const open = () => {
    const r = openChest(meta);
    if (!r.ok) { act(r); return; }
    const won = HEROES.find((h) => h.id === r.drop.heroId);
    if (!won) return;
    const strip = Array.from({ length: REEL_ITEMS }, (_, i) =>
      i === REEL_STOP ? won : CHEST_POOL[Math.floor(Math.random() * CHEST_POOL.length)]);
    setOpening(true);
    setDrop(null);
    setReel(strip);
    sfx('click', 0.8);
    setTimeout(() => {
      act(r);
      setDrop(r.drop);
      setReel(null);
      setOpening(false);
      sfx('pick');
    }, REEL_MS + 60);
  };
  const dropHero = drop ? HEROES.find((h) => h.id === drop.heroId) : undefined;
  const offset = -(REEL_STOP * REEL_CELL) + REEL_VIEW / 2 - REEL_CELL / 2;
  return (
    <div>
      <p className="mb-4 text-center text-[9px] leading-5 text-slate-300">{t('Сундук стоит {n} 🪙. Внутри — боец одной из редкостей. Повтор возвращает монеты.', { n: CHEST_PRICE })}</p>
      <div className="px-panel mb-5 flex flex-col items-center gap-3 p-4">
        {reel ? (
          <div className="relative h-[88px] overflow-hidden" style={{ width: REEL_VIEW }}>
            <div className="absolute left-1/2 top-0 z-10 h-full w-[3px] -translate-x-1/2 bg-yellow-300" />
            <div className="absolute left-0 top-0 flex h-full"
              style={{
                width: REEL_ITEMS * REEL_CELL,
                transform: `translateX(${reelGo ? offset : 0}px)`,
                transition: reelGo ? `transform ${REEL_MS}ms cubic-bezier(0.15, 0.7, 0.1, 1)` : 'none',
              }}>
              {reel.map((h, i) => (
                <div key={i} className="flex h-full shrink-0 items-center justify-center border-b-4"
                  style={{ width: REEL_CELL, borderColor: RARITY_BY_ID[h.rarity].color }}>
                  <Sprite id={`h_${h.id}`} size={3} />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex h-[88px] items-center justify-center text-4xl">
            {dropHero && drop ? <Sprite id={`h_${dropHero.id}`} size={4} /> : <span className="text-slate-500">🎁</span>}
          </div>
        )}
        {dropHero && drop && !opening && (
          <div className="text-center">
            <div className="text-[11px]" style={{ color: RARITY_BY_ID[drop.rarity].color }}>{t(RARITY_BY_ID[drop.rarity].name)}: {t(dropHero.name)} — {t(dropHero.title)}</div>
            {drop.refund > 0 && <div className="mt-1 text-[8px] text-orange-300">{t('повтор: +{n}', { n: drop.refund })} <CoinIcon size={10} /></div>}
          </div>
        )}
        <button disabled={!can} onClick={open}
          className={`border-2 px-4 py-2 text-[9px] ${can ? 'border-yellow-300 bg-[#2a6a4a] text-white hover:brightness-110' : 'border-slate-600 text-slate-500'}`}>
          {opening ? t('Открываем…') : <>{t('Открыть')} · {CHEST_PRICE} <CoinIcon size={12} /></>}
        </button>
      </div>
      <div className="mb-3 text-[10px] text-orange-300">{t('Шансы редкости')}</div>
      <div className="grid gap-2 sm:grid-cols-2">
        {RARITIES.map((r) => {
          const names = CHEST_POOL.filter((h) => h.rarity === r.id).map((h) => t(h.name)).join(', ');
          return (
            <div key={r.id} className="px-panel p-2 text-[8px] leading-4">
              <div style={{ color: r.color }}>{t(r.name)} · {r.weight}%</div>
              <div className="text-slate-400">{names || '—'}</div>
              <div className="text-slate-500">{t('повтор: +{n}', { n: r.dupe })} <CoinIcon size={10} /></div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ колесо фортуны: одно бесплатное вращение в час
const WHEEL_COLORS = ['#6e2b4a', '#7a5a22', '#24606a', '#4a2a72', '#2e5a2e', '#6a2a2a', '#2a4a7a', '#5a3a1a'];
function WheelPanel({ meta, act }: { meta: Meta; act: (r: Result) => void }) {
  const [now, setNow] = useState(() => Date.now());
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [won, setWon] = useState<{ prize: WheelPrize; n: number } | null>(null);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const left = wheelReadyIn(meta.wheelAt, now);
  const slice = 360 / WHEEL_PRIZES.length;
  const spin = () => {
    const r = spinWheel(meta, Date.now());
    if (!r.ok) { act(r); return; }
    setSpinning(true);
    setWon(null);
    // крутим несколько оборотов и останавливаем стрелку на выигранном секторе
    const center = r.index * slice + slice / 2;
    const base = Math.ceil(angle / 360) * 360;
    setAngle(base + 1440 + (360 - center));
    setTimeout(() => { act(r); setSpinning(false); setWon({ prize: r.prize, n: Date.now() }); sfx('pick'); }, 3200);
  };
  const gradient = `conic-gradient(${WHEEL_COLORS.map((c, i) => `${c} ${i * (100 / WHEEL_COLORS.length)}% ${(i + 1) * (100 / WHEEL_COLORS.length)}%`).join(', ')})`;
  return (
    <div>
      <p className="mb-4 text-center text-[9px] leading-5 text-slate-300">{t('Одно бесплатное вращение в час. Призы — монеты и искры.')}</p>
      <div className="relative mx-auto mb-3 h-[200px] w-[200px]">
        <div className="absolute left-1/2 -top-2 z-10 -translate-x-1/2 text-[14px] text-yellow-300">▼</div>
        <div className="relative h-full w-full rounded-full border-4 border-[#3a2a18]"
          style={{ background: gradient, transform: `rotate(${angle}deg)`, transition: spinning ? 'transform 3.2s cubic-bezier(0.2, 0.7, 0.1, 1)' : 'none' }}>
          {WHEEL_PRIZES.map((p, i) => (
            <div key={i} className="pointer-events-none absolute inset-0" style={{ transform: `rotate(${i * slice + slice / 2}deg)` }}>
              <div className="absolute left-1/2 top-[16px] flex -translate-x-1/2 flex-col items-center gap-[2px] text-[10px] text-white"
                style={{ textShadow: '1px 1px 0 #000, -1px 0 0 #000, 0 -1px 0 #000' }}>
                <span>{p.amount}</span>
                {p.kind === 'coins' ? <CoinIcon size={14} /> : <SparkIcon size={14} />}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mb-3 flex h-7 items-center justify-center">
        {won && !spinning && (
          <span key={won.n} className="pop-in inline-flex items-center gap-2 text-[13px] text-yellow-200">
            +{won.prize.amount} {won.prize.kind === 'coins' ? <CoinIcon size={16} /> : <SparkIcon size={16} />}
          </span>
        )}
      </div>
      <div className="flex flex-col items-center gap-2">
        <div className="text-[9px] text-slate-300">
          {left > 0 ? t('Следующее бесплатное вращение через {n}', { n: formatWait(left) }) : t('Бесплатное вращение готово!')}
        </div>
        <button disabled={left > 0 || spinning} onClick={spin}
          className={`border-2 px-4 py-2 text-[9px] ${left <= 0 && !spinning ? 'border-yellow-300 bg-[#2a6a4a] text-white hover:brightness-110' : 'border-slate-600 text-slate-500'}`}>
          {spinning ? t('Крутится…') : t('Крутить')}
        </button>
      </div>
    </div>
  );
}
