import { noop, cvStub, check, done } from './stub';
import { Game } from '../game/engine';
import { HEROES } from '../game/heroes';
import { WEAPONS } from '../game/weapons';
import { HERO_SPRITES, NPC_SPRITES, WEAPON_SPRITES } from '../game/spriteData';
import {
  defaultMeta, sanitizeMeta, buyHero, buyWeapon, claimQuest, bankRun, countRun, setLoadout, runHero, QUESTS, WEAPON_PRICES, questDone, NPCS,
  buyCosmetic, toggleCosmetic, runCosmetics,
} from '../game/meta';

// 1) у каждого бойца, NPC и оружия есть спрайт — иначе игра упадёт при отрисовке
for (const h of HEROES) check(`hero sprite exists: ${h.id}`, !!HERO_SPRITES[h.id]);
for (const n of NPCS) check(`npc sprite exists: ${n.id}`, !!NPC_SPRITES[n.id]);
const missing = WEAPONS.filter((w) => !WEAPON_SPRITES[w.id]).map((w) => w.id);
check('every weapon has a sprite', missing.length === 0, { missing });

// 2) один стартовый боец бесплатный, два в магазине за 🪙, остальные — только из сундуков; оружие из магазина есть в игре
check('1 free hero (knight)', HEROES.filter((h) => h.source === 'free').map((h) => h.id).join() === 'knight');
check('2 shop heroes for coins', HEROES.filter((h) => h.source === 'shop').length === 2);
check('every hero has a rarity and a source', HEROES.every((h) => ['common', 'rare', 'epic', 'mythic', 'legendary'].includes(h.rarity) && ['free', 'shop', 'chest'].includes(h.source)));
check('a free hero is owned from the start', defaultMeta().heroes.join() === 'knight');
const shopIds = Object.keys(WEAPON_PRICES);
check('every shop weapon exists in WEAPONS', shopIds.every((id) => WEAPONS.some((w) => w.id === id)));
check('new weapons are in the drop pool (rarity set)', WEAPONS.filter((w) => shopIds.includes(w.id)).every((w) => w.rarity >= 0 && w.rarity <= 4));

// 3) покупки: деньги списываются, повторная покупка и нехватка монет отклоняются
let m = { ...defaultMeta(), wallet: 1000 };
const h = buyHero(m, 'paladin');
check('buy paladin with enough coins', h.ok && h.meta.wallet === 700 && h.meta.heroes.includes('paladin'));
if (h.ok) {
  check('cannot buy the same hero twice', !buyHero(h.meta, 'paladin').ok);
}
check('cannot buy hero without coins', !buyHero({ ...m, wallet: 10 }, 'hunter').ok);
check('chest-only hero cannot be bought in the shop', !buyHero({ ...m, wallet: 99999 }, 'berserker').ok);
const w = buyWeapon(m, 'lavahammer');
check('buy lavahammer (700)', w.ok && w.meta.wallet === 300 && w.meta.weapons.includes('lavahammer'));
check('cannot buy weapon without coins', !buyWeapon({ ...m, wallet: 699 }, 'lavahammer').ok);

// 4) выбор снаряжения: только купленное, иначе откат на стандартное
const lo = setLoadout({ ...m, heroes: [...m.heroes, 'paladin'], weapons: ['shuriken'] }, 'paladin', 'shuriken');
check('loadout picks owned hero and weapon', lo.loadout.hero === 'paladin' && lo.loadout.weapon === 'shuriken');
const bad = setLoadout(lo, 'berserker', 'lavahammer');
check('loadout rejects unowned hero/weapon', bad.loadout.hero === 'paladin' && bad.loadout.weapon === null);
const rh = runHero(lo);
check('run hero gets chosen weapon in slot 2', rh.id === 'paladin' && rh.weapons[1] === 'shuriken');

// 5) учёт похода: прирост, без двойного счёта
let t = defaultMeta();
t = countRun(t);
t = bankRun(t, { coins: 120, killsBy: { goblin: 5 }, floor: 2, won: false });
t = bankRun(t, { coins: 150, killsBy: { goblin: 3, slimeKing: 1 }, floor: 6, won: true });
check('coins banked to wallet and lifetime total', t.wallet === 270 && t.totals.coinsEarned === 270, t.totals);
check('kills accumulated per type', t.totals.killsBy.goblin === 8 && t.totals.killsBy.slimeKing === 1, t.totals.killsBy);
check('win counted once and best floor kept', t.totals.wins === 1 && t.totals.bestFloor === 6);

// 6) квесты: прогресс от статистики, награда один раз
const kill10 = QUESTS.find((q) => q.id === 'kill10')!;
check('quest not done at 8 kills', !questDone(kill10, { ...t.totals, killsBy: { goblin: 8 } }));
const k = { ...t, totals: { ...t.totals, killsBy: { goblin: 12 } } };
const c1 = claimQuest(k, 'kill10');
check('claim kill10 pays 50', c1.ok && c1.meta.wallet === k.wallet + 50);
if (c1.ok) check('quest cannot be claimed twice', !claimQuest(c1.meta, 'kill10').ok);
check('unfinished quest cannot be claimed', !claimQuest(t, 'bosses3').ok);

// 7) сохранённые данные из localStorage чистятся: неизвестные id и отрицательные числа отбрасываются
const s = sanitizeMeta({ wallet: -5, heroes: ['knight', 'nope'], weapons: ['flail', 'fake'], loadout: { hero: 'nope', weapon: 'fake' }, claimed: ['kill10', 'x'] });
check('sanitize drops junk', s.wallet === 0 && !s.heroes.includes('nope') && s.weapons.join() === 'flail' && s.loadout.hero === 'knight' && s.loadout.weapon === null && s.claimed.join() === 'kill10', s);

// 8) новые навыки работают в живой игре и не ломают кадр
const noopCb = { onDead: noop, onWin: noop, onPerks: noop, onPause: noop };
for (const id of ['paladin', 'hunter', 'berserker', 'raven', 'thunder', 'aurel']) {
  const hd = HEROES.find((x) => x.id === id)!;
  const g: any = new Game(cvStub(), cvStub(), hd, noopCb);
  g.loadFloor(1);
  const dmg0 = g.player.mods.dmg;
  g.player.skillCd = 0;
  g.useSkill();
  if (id === 'paladin') check('paladin skill grants invulnerability', g.player.invuln >= 2.4);
  if (id === 'hunter') check('hunter skill gives damage/crit buff', g.player.buff > 7);
  if (id === 'raven') check('raven skill raises fire rate for 6s', g.player.rateT > 5 && g.player.mods.rate > 1, { rate: g.player.mods.rate, rateT: g.player.rateT });
  if (id === 'aurel') check('aurel skill grants 2s invulnerability', g.player.invuln >= 1.9);
  if (id === 'berserker') {
    check('berserker skill x1.6 damage', Math.abs(g.player.mods.dmg / dmg0 - 1.6) < 1e-9);
    g.player.skillCd = 0; g.useSkill();
    check('berserker re-cast does not stack damage', Math.abs(g.player.mods.dmg / dmg0 - 1.6) < 1e-9);
    for (let i = 0; i < 700; i++) g.update(1 / 60);
    check('berserker rage ends after 6s and restores damage', Math.abs(g.player.mods.dmg - dmg0) < 1e-9 && g.player.rageT === 0, { d: g.player.mods.dmg });
  }
  for (let i = 0; i < 120; i++) g.update(1 / 60);
  check(`${id} plays a run without exceptions`, true);
}

// 9) убийства по типам попадают в статистику игры (для квестов)
const gg: any = new Game(cvStub(), cvStub(), HEROES[0], noopCb);
gg.loadFloor(1);
const en = gg.enemies.find((e: any) => !e.dead && e.spawn <= 0);
if (en) { gg.killEnemy(en, true); check('killsBy counts by enemy id', gg.statsNow().killsBy[en.def.id] === 1, gg.statsNow().killsBy); }

// косметика за искры 🔶 (отдельно от монет и кристаллов)
{
  let m = defaultMeta();
  const r0 = buyCosmetic(m, 'trail-frost');
  check('cosmetic: cannot buy without sparks', !r0.ok);
  m = { ...m, sparks: 300 };
  check('cosmetic: test sets 300 sparks, no coins/gems', m.sparks === 300 && m.wallet === 0 && m.gems === 0);
  const r1 = buyCosmetic(m, 'tracer-rainbow');
  check('cosmetic: rainbow tracer costs 200 sparks', r1.ok && r1.meta.sparks === 100 && r1.meta.cosmetics.includes('tracer-rainbow'));
  m = r1.ok ? r1.meta : m;
  check('cosmetic: cannot buy twice', !buyCosmetic(m, 'tracer-rainbow').ok);
  check('cosmetic: unknown id rejected', !buyCosmetic(m, 'nope').ok);
  const t1 = toggleCosmetic(m, 'tracer-rainbow');
  check('cosmetic: equip tracer', t1.ok && t1.meta.loadout.tracer === 'tracer-rainbow' && runCosmetics(t1.meta).tracer === 'tracer-rainbow');
  m = t1.ok ? t1.meta : m;
  const t2 = toggleCosmetic(m, 'tracer-rainbow');
  check('cosmetic: second toggle unequips', t2.ok && t2.meta.loadout.tracer === null);
  check('cosmetic: equip unowned rejected', !toggleCosmetic(defaultMeta(), 'trail-gold').ok);
  const eq = toggleCosmetic({ ...m, sparks: m.sparks + 500 }, 'trail-gold');
  check('cosmetic: trail and tracer are separate slots', !eq.ok || eq.meta.loadout.tracer === m.loadout.tracer);
  const saved = sanitizeMeta({ sparks: 50, cosmetics: ['trail-gold', 'bogus'], loadout: { trail: 'tracer-fire', tracer: 'tracer-fire' } });
  check('sanitize: sparks kept, unowned cosmetic dropped', saved.sparks === 50 && saved.cosmetics.join() === 'trail-gold' && saved.loadout.trail === null && saved.loadout.tracer === null);
  const kept = sanitizeMeta({ cosmetics: ['trail-gold'], loadout: { trail: 'trail-gold', tracer: null } });
  check('sanitize: owned trail stays equipped', kept.loadout.trail === 'trail-gold');
  check('sanitize: old saves get default cosmetics', sanitizeMeta({}).sparks === 0 && sanitizeMeta({}).loadout.trail === null);
}
// трассер реально оставляет след у своих пуль, у чужих — нет
{
  const gt = new Game(cvStub(), cvStub(), HEROES[0], { onDead: noop, onWin: noop, onPerks: noop, onPause: noop }, { cosmetics: { trail: 'trail-gold', tracer: 'tracer-rainbow' } });
  const anyT = gt as any;
  check('engine: trail colour applied', gt.trailColor === '#ffd23f' && gt.tracerId === 'tracer-rainbow');
  anyT.bullets = [];
  anyT.loadFloor(1);
  const px = gt.player.x, py = gt.player.y;
  const own = anyT.mkBullet({ x: px, y: py, vx: 60, vy: 0, dmg: 1, r: 2, life: 1, friendly: true, style: 'bullet' });
  const foe = anyT.mkBullet({ x: px, y: py, vx: 60, vy: 0, dmg: 1, r: 2, life: 1, friendly: false, style: 'eorb' });
  check('engine: own bullet gets tracer, enemy bullet does not', own.tracer === 'tracer-rainbow' && foe.tracer === null);
  for (let i = 0; i < 20; i++) anyT.updateBullets(1 / 60);
  check('engine: tracer keeps last 14 points', own.tr.length === 14, { len: own.tr.length });
  check('engine: enemy bullet has no trail', foe.tr.length === 0, { len: foe.tr.length });
  // след при ходьбе: цветные силуэты появляются, пока герой идёт
  gt.keys.clear(); gt.keys.add('d');
  for (let i = 0; i < 40; i++) gt.update(1 / 60);
  check('engine: walking leaves coloured ghosts', gt.player.moving && gt.player.trail.length > 0, { moving: gt.player.moving, ghosts: gt.player.trail.length });
  const plain = new Game(cvStub(), cvStub(), HEROES[0], { onDead: noop, onWin: noop, onPerks: noop, onPause: noop });
  plain.keys.clear(); plain.keys.add('d');
  for (let i = 0; i < 40; i++) plain.update(1 / 60);
  check('engine: no cosmetic -> no walking ghosts', plain.player.trail.length === 0);
}

// искры из испытаний банкуются в мету
{
  const b = bankRun(defaultMeta(), { coins: 0, sparks: 7, killsBy: {}, floor: 1, won: false });
  check('bankRun banks run sparks', b.sparks === 7, { sparks: b.sparks });
  check('bankRun without sparks keeps balance', bankRun(b, { coins: 0, killsBy: {}, floor: 1, won: false }).sparks === 7);
}

// 9) сундуки и колесо: редкости, повторы, цены, кулдаун колеса
import { RARITIES, CHEST_POOL, CHEST_PRICE, rollChestHero } from '../game/rarity';
import { WHEEL_PRIZES, WHEEL_COOLDOWN_MS, wheelReadyIn, rollWheel } from '../game/wheel';
import { openChest, spinWheel } from '../game/meta';
{
  for (const r of RARITIES) check(`rarity ${r.id} has at least one chest hero`, CHEST_POOL.some((h) => h.rarity === r.id));
  check('rarity weights sum to 100', RARITIES.reduce((s, r) => s + r.weight, 0) === 100);
  check('chest pool has no free hero', CHEST_POOL.every((h) => h.source !== 'free'));
  check('wheel weights sum to 100', WHEEL_PRIZES.reduce((s, p) => s + p.weight, 0) === 100);
  check('wheel prizes are only coins or sparks', WHEEL_PRIZES.every((p) => (p.kind === 'coins' || p.kind === 'sparks') && p.amount > 0));
  // rnd = 0 — первая редкость (обычная), первый боец в ней
  check('rollChestHero with rnd 0 gives a common hero', rollChestHero(CHEST_POOL, () => 0)?.rarity === 'common');
  // rnd почти 1 — последняя редкость (легендарная)
  check('rollChestHero with rnd ~1 gives a legendary hero', rollChestHero(CHEST_POOL, () => 0.9999)?.rarity === 'legendary');

  const rich = { ...defaultMeta(), wallet: 1000 };
  check('chest costs CHEST_PRICE coins', CHEST_PRICE === 300);
  const poor = openChest({ ...defaultMeta(), wallet: CHEST_PRICE - 1 });
  check('chest refuses without enough coins', !poor.ok);
  // сундук с новым бойцом: монеты списаны, боец добавлен
  const first = openChest(rich, () => 0);
  check('chest adds a new hero and charges the price', first.ok && first.meta.wallet === 1000 - CHEST_PRICE && first.meta.heroes.includes(first.drop.heroId) && first.drop.refund === 0);
  if (first.ok) {
    // тот же боец второй раз: возврат монет по редкости
    const again = openChest({ ...first.meta, wallet: 1000 }, () => 0);
    check('duplicate hero refunds coins by rarity', again.ok && again.drop.refund === RARITIES[0].dupe && again.meta.wallet === 1000 - CHEST_PRICE + RARITIES[0].dupe, { drop: again.ok && again.drop });
    check('duplicate does not add a second copy', again.ok && again.meta.heroes.filter((x) => x === first.drop.heroId).length === 1);
  }
  // колесо: первый раз сразу, потом час ожидания
  const t0 = 1_000_000_000_000;
  const s1 = spinWheel({ ...defaultMeta(), wallet: 0 }, t0, () => 0);
  check('first wheel spin is free and pays the first prize', s1.ok && s1.prize === WHEEL_PRIZES[0] && s1.meta.wallet === WHEEL_PRIZES[0].amount && s1.meta.wheelAt === t0);
  if (s1.ok) {
    const early = spinWheel(s1.meta, t0 + WHEEL_COOLDOWN_MS - 1000, () => 0);
    check('wheel is locked for an hour', !early.ok);
    const later = spinWheel(s1.meta, t0 + WHEEL_COOLDOWN_MS, () => 0);
    check('wheel is free again after an hour', later.ok);
  }
  check('wheelReadyIn is 0 for a never-spun wheel', wheelReadyIn(0, t0) === 0);
  check('rollWheel index stays in range', [0, 0.5, 0.9999].every((x) => rollWheel(() => x) < WHEEL_PRIZES.length));
  // старые сохранения без wheelAt не ломаются
  const old = sanitizeMeta({ wallet: 5 });
  check('old saves get wheelAt = 0', old.wheelAt === 0 && old.wallet === 5);
}
done('shop');
