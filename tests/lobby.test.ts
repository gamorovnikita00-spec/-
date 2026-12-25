import { noop, cvStub, check, done } from './stub';
import { Game } from '../game/engine';
import { HEROES } from '../game/heroes';
import { COMPANIONS } from '../game/companions';
import { LOBBY_SOLIDS, LOBBY_SPOTS, LOBBY_SPAWN, LOBBY_BOUNDS, WORLD_W, WORLD_H, canStand, nearSpot } from '../game/lobby';
import { rollWeapon, SHOP_ONLY_WEAPONS } from '../game/weapons';
import {
  defaultMeta, buyCompanion, setCompanion, runCompanion, bankRun, claimQuest, QUESTS, type Meta, type Totals,
} from '../game/meta';

const noopCb = { onDead: noop, onWin: noop, onPerks: noop, onPause: noop };

// 1) комната: BFS по пикселям от точки спавна
const W = WORLD_W, H = WORLD_H;
const seen = new Uint8Array(W * H);
const idx = (x: number, y: number) => y * W + x;
const q: number[] = [];
if (canStand(LOBBY_SPAWN.x, LOBBY_SPAWN.y)) { seen[idx(LOBBY_SPAWN.x, LOBBY_SPAWN.y)] = 1; q.push(idx(LOBBY_SPAWN.x, LOBBY_SPAWN.y)); }
check('spawn point can stand', seen[idx(LOBBY_SPAWN.x, LOBBY_SPAWN.y)] === 1, LOBBY_SPAWN);
for (let head = 0; head < q.length; head++) {
  const cur = q[head]; const x = cur % W; const y = (cur - x) / W;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[idx(nx, ny)]) continue;
    if (!canStand(nx, ny)) continue;
    seen[idx(nx, ny)] = 1; q.push(idx(nx, ny));
  }
}
// каждая точка взаимодействия достижима: есть проходимая клетка в радиусе
for (const s of LOBBY_SPOTS) {
  let ok = false;
  for (let y = Math.floor(s.y - s.r); y <= s.y + s.r && !ok; y++) {
    for (let x = Math.floor(s.x - s.r); x <= s.x + s.r && !ok; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      if (Math.hypot(x - s.x, y - s.y) < s.r && seen[idx(x, y)]) ok = true;
    }
  }
  check(`spot reachable: ${s.id}`, ok);
  check(`spot near prompt works: ${s.id}`, nearSpot(s.x, s.y)?.id === s.id);
}
// проходимые клетки не пересекают мебель: центр каждого препятствия недоступен
for (const b of LOBBY_SOLIDS) {
  check(`solid not standable at center: ${b.x},${b.y}`, !canStand(b.x + b.w / 2, b.y + b.h / 2));
}
// сама точка спавна не внутри мебели и внутри границ
const { x0, y0, x1, y1 } = LOBBY_BOUNDS;
check('spawn inside bounds', LOBBY_SPAWN.x > x0 && LOBBY_SPAWN.x < x1 && LOBBY_SPAWN.y > y0 && LOBBY_SPAWN.y < y1);
check('canStand rejects outside bounds', !canStand(x0 - 5, 150) && !canStand(200, y1 + 5));
check('canStand rejects inside solid', !canStand(LOBBY_SOLIDS[0].x + 2, LOBBY_SOLIDS[0].y + 2));
check('reachable room is not tiny', seen.reduce((a, b) => a + b, 0) > 5000, { cells: seen.reduce((a, b) => a + b, 0) });

// 2) компаньоны: покупка только за кристаллы, без дублей, выбрать можно только купленного
const base: Meta = { ...defaultMeta(), wallet: 5000, gems: 0 };
const first = COMPANIONS[0];
check('companion costs gems, not coins (5000 coins, 0 gems → refused)', !buyCompanion(base, first.id).ok);
const rich = { ...base, gems: 100 };
const bought = buyCompanion(rich, first.id);
check('buy companion with gems', bought.ok && bought.meta.gems === 100 - first.price && bought.meta.companions.includes(first.id) && bought.meta.wallet === 5000, bought.ok ? bought.meta : bought);
if (bought.ok) {
  check('cannot buy same companion twice', !buyCompanion(bought.meta, first.id).ok);
  const sel = setCompanion(bought.meta, first.id);
  check('equip owned companion', runCompanion(sel) === first.id);
  check('cannot equip unowned companion', runCompanion(setCompanion(base, first.id)) === null);
  check('unequip companion', runCompanion(setCompanion(sel, null)) === null);
}
check('unknown companion rejected', !buyCompanion(rich, 'nope').ok);
const poor = buyCompanion({ ...base, gems: 1 }, COMPANIONS[1].id);
check('not enough gems rejected', !poor.ok);
for (const c of COMPANIONS) check(`companion has price and apply: ${c.id}`, c.price > 0 && typeof c.apply === 'function');

// компаньон реально меняет бойца в походе
const g0: any = new Game(cvStub(), cvStub(), HEROES[0], noopCb);
const g1: any = new Game(cvStub(), cvStub(), HEROES[0], noopCb, { companion: 'wisp' });
check('companion applied in run', g1.companion === 'wisp' && Math.abs(g1.player.mods.dmg / g0.player.mods.dmg - 1.15) < 1e-9, { c: g1.companion });
const g2: any = new Game(cvStub(), cvStub(), HEROES[0], noopCb, { companion: 'missing' });
check('unknown companion id ignored in run', g2.companion === null);

// 3) кристаллы при подсчёте похода: 2 за босса, 5 за победу, без двойного счёта
const m0 = defaultMeta();
const afterBoss = bankRun(m0, { coins: 0, killsBy: { slimeKing: 1 }, floor: 2, won: false });
check('boss kill banks 2 gems', afterBoss.gems === m0.gems + 2, afterBoss.gems);
const afterWin = bankRun(m0, { coins: 0, killsBy: { slimeKing: 1, lich: 1 }, floor: 6, won: true });
check('two bosses + win = 9 gems', afterWin.gems === m0.gems + 9, afterWin.gems);
const plain = bankRun(m0, { coins: 30, killsBy: { goblin: 5 }, floor: 1, won: false });
check('normal kills bank no gems', plain.gems === m0.gems && plain.wallet === m0.wallet + 30);
// прирост, а не полные счётчики: повторный учёт того же боса не даёт новых кристаллов
const again = bankRun(afterBoss, { coins: 0, killsBy: { slimeKing: 0 }, floor: 2, won: false });
check('no double counting of gems on re-bank', again.gems === afterBoss.gems);

// квестовая награда в кристаллах
const big = (): Totals => {
  const t = defaultMeta().totals;
  const out: Totals = { ...t, killsBy: {} };
  for (const k of ['coinsEarned', 'runs', 'wins', 'bestFloor'] as const) out[k] = 1e6;
  return out;
};
const winQuest = QUESTS.find((x) => x.id === 'win')!;
const r = claimQuest({ ...defaultMeta(), totals: { ...big(), wins: 1 } }, winQuest.id);
check('win quest pays 400 coins and 10 gems', r.ok && r.meta.wallet === defaultMeta().wallet + 400 && r.meta.gems === defaultMeta().gems + 10, r.ok ? r.meta : r);
const coinQuest = QUESTS.find((x) => x.id === 'kill10')!;
const r2 = claimQuest({ ...defaultMeta(), totals: { ...big(), killsBy: { goblin: 10 } } }, coinQuest.id);
check('coin-only quest pays no gems', r2.ok && r2.meta.gems === defaultMeta().gems, r2.ok ? r2.meta : r2);

// 4) сундуки не выдают оружие, которое продаётся только у торговки
let leaked = new Set<string>();
for (let tier = 0; tier <= 2; tier++) for (let f = 1; f <= 8; f++) for (let i = 0; i < 400; i++) {
  const d = rollWeapon(tier, f);
  if (SHOP_ONLY_WEAPONS.has(d.id)) leaked.add(d.id);
}
check('chests never drop shop-only weapons', leaked.size === 0, [...leaked]);


// сундуки и колесо фортуны: есть на карте, стоят на полу и не внутри мебели
{
  const ids = LOBBY_SPOTS.map((s) => s.id);
  check('lobby has chest and wheel spots', ids.includes('chest') && ids.includes('wheel'), { ids });
  for (const id of ['chest', 'wheel'] as const) {
    const s = LOBBY_SPOTS.find((x) => x.id === id)!;
    check(`${id} spot is standable`, canStand(s.x, s.y), { x: s.x, y: s.y });
    check(`${id} spot is inside the room`, s.x >= LOBBY_BOUNDS.x0 && s.x <= LOBBY_BOUNDS.x1 && s.y >= LOBBY_BOUNDS.y0 && s.y <= LOBBY_BOUNDS.y1);
    check(`${id} spot is reachable (near prompt triggers)`, nearSpot(s.x, s.y)?.id === id, { near: nearSpot(s.x, s.y)?.id });
  }
}
// новогодний декор не перекрывает стартовую точку и места взаимодействия
{
  check('spawn point is still standable with the tree and gifts', canStand(LOBBY_SPAWN.x, LOBBY_SPAWN.y));
  // точки торговки и кузнеца стоят у прилавка и стола — там встать нельзя по задумке
  for (const s of LOBBY_SPOTS.filter((x) => x.id !== 'merchant' && x.id !== 'smith')) check(`spot ${s.id} stays standable with decor`, canStand(s.x, s.y), { x: s.x, y: s.y });
}
done('lobby');
