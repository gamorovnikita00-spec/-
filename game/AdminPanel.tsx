// Кнопка и панель личной админки (см. admin.ts). Показываются только при включённом режиме.
import { useState } from 'react';
import type { Meta } from './meta';
import { t } from './i18n';
import { adminEnabled, adminFromUrl, adminDisable, adminGrant, adminUnlockAll, adminReset, adminCheats, setCheat, IS_DEV, type Cheats } from './admin';

export function AdminPanel({ meta, setMeta }: { meta: Meta; setMeta: (f: (m: Meta) => Meta) => void }) {
  const [on, setOn] = useState(() => { adminFromUrl(); return adminEnabled(); });
  const [open, setOpen] = useState(IS_DEV); // в разработке меню сразу на экране
  const [cheats, setCheats] = useState<Cheats>(() => adminCheats());
  const toggle = (k: keyof Cheats) => { const next = { ...cheats, [k]: !cheats[k] }; setCheats(next); setCheat(next); };
  if (!on) return null;
  const btn = 'w-full border-2 border-[#8a94d8] bg-[#2a2f55] px-2 py-2 text-[9px] text-white active:translate-y-[1px]';
  return (
    <div className="pointer-events-auto" style={{ position: 'fixed', left: 8, bottom: 8, zIndex: 60 }}>
      <button onClick={() => setOpen(!open)} className="border-2 border-[#ff6ad5] bg-[#3a1040] px-2 py-1 text-[8px] text-[#ffd0f5]">⚙ ADMIN</button>
      {open && (
        <div className="px-panel mt-2 flex w-[190px] flex-col gap-2 p-3" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
          <div className="text-[8px] text-slate-400">{`🪙 ${meta.wallet} · 🔶 ${meta.sparks} · 💎 ${meta.gems}`}</div>
          <button className={btn} onClick={() => setMeta((m) => adminGrant(m, { coins: 1000 }))}>+1000 🪙</button>
          <button className={btn} onClick={() => setMeta((m) => adminGrant(m, { sparks: 500 }))}>+500 🔶</button>
          <button className={btn} onClick={() => setMeta((m) => adminGrant(m, { gems: 100 }))}>+100 💎</button>
          <button className={btn} onClick={() => setMeta((m) => adminUnlockAll(m))}>{t('Открыть всё')}</button>
          <button className={btn} onClick={() => { if (window.confirm(t('Сбросить весь прогресс? Это нельзя отменить.'))) setMeta(() => adminReset()); }}>{t('Сбросить прогресс')}</button>
          <div className="text-[8px] text-slate-400">{t('Читы (действуют в следующем забеге)')}</div>
          <button className={btn} onClick={() => toggle('god')}>{t('Бессмертие')}: {cheats.god ? t('ВКЛ') : t('ВЫКЛ')}</button>
          <button className={btn} onClick={() => toggle('energy')}>{t('Бесконечная энергия')}: {cheats.energy ? t('ВКЛ') : t('ВЫКЛ')}</button>
          <button className={btn} onClick={() => toggle('noCooldown')}>{t('Умение без перезарядки')}: {cheats.noCooldown ? t('ВКЛ') : t('ВЫКЛ')}</button>
          {!IS_DEV && <button className={btn} onClick={() => { adminDisable(); setOn(false); }}>{t('Выключить админ-режим')}</button>}
        </div>
      )}
    </div>
  );
}
