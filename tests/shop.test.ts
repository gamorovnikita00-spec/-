import { noop, cvStub, check, done } from './stub';
import { Game } from '../game/engine';
import { HEROES } from '../game/heroes';
import { WEAPONS } from '../game/weapons';
import { HERO_SPRITES, NPC_SPRITES, WEAPON_SPRITES } from '../game/spriteData';
import {
  defaultMeta, sanitizeMeta, buyHero, buyWeapon, claimQuest, bankRun, countRun, setLoadout, runHero, QUESTS, WEAPON_PRICES, questDone, NPCS,
} from '../game/meta';

// 1) у каждого бойца, NPC и оружия есть спрайт — иначе игра упадёт при отрисовке
for (const h of HEROES) check(`hero sprite exists: ${h.id}`, !!HERO_SPRITES[h.id]);
for (const n of NPCS) check(`npc sprite exists: ${n.id}`, !!NPC_SPRITES[n.id]);
const missing = WEAPONS.filter((w) => !WEAPON_SPRITES[w.id]).map((w) => w.id);
check('every weapon has a sprite', missing.length === 0, { missing });

// 2) новые бойцы платные, первые четыре бесплатны; оружие из магазина есть в игре
check('4 free heroes, 3 paid', HEROES.filter((h) => !h.price).length === 4 && HEROES.filter((h) => h.price).length === 3);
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
check('cannot buy hero without coins', !buyHero({ ...m, wallet: 10 }, 'berserker').ok);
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
for (const id of ['paladin', 'hunter', 'berserker']) {
  const hd = HEROES.find((x) => x.id === id)!;
  const g: any = new Game(cvStub(), cvStub(), hd, noopCb);
  g.loadFloor(1);
  const dmg0 = g.player.mods.dmg;
  g.player.skillCd = 0;
  g.useSkill();
  if (id === 'paladin') check('paladin skill grants invulnerability', g.player.invuln >= 2.4);
  if (id === 'hunter') check('hunter skill gives damage/crit buff', g.player.buff > 7);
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

done('shop');
