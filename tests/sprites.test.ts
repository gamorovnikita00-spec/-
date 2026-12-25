import { check, done } from './stub';
import {
  raster, COMPANION_SPRITES, HERO_SPRITES, ENEMY_SPRITES, PROP_SPRITES, NPC_SPRITES, WEAPON_SPRITES, type SpriteSrc,
} from '../game/spriteData';

// Каждый спрайт должен рисоваться: не нулевой размер и есть хотя бы один видимый пиксель.
// Раньше у компаньонов стояла ширина 0, и они рисовались пустыми.
const groups: [string, Record<string, SpriteSrc>][] = [
  ['companion', COMPANION_SPRITES], ['hero', HERO_SPRITES], ['enemy', ENEMY_SPRITES],
  ['prop', PROP_SPRITES], ['npc', NPC_SPRITES], ['weapon', WEAPON_SPRITES],
];
for (const [kind, set] of groups) {
  for (const [id, src] of Object.entries(set)) {
    const r = raster(src, 0);
    let visible = 0;
    for (let i = 3; i < r.px.length; i += 4) if (r.px[i] > 0) visible++;
    check(`${kind} sprite draws: ${id}`, r.w > 0 && r.h > 0 && visible > 0, { w: r.w, h: r.h, visible });
  }
}

// новогодние шапочки: у всех врагов, кроме финального босса и турели
import { wearsSantaHat } from '../game/render';
import { ENEMIES } from '../game/enemies';
{
  check('final boss has no santa hat', !wearsSantaHat('finalBoss'));
  check('turret has no santa hat (no head)', !wearsSantaHat('turret'));
  const others = Object.values(ENEMIES).filter((d: any) => d.id !== 'finalBoss' && d.id !== 'turret');
  check('every other enemy wears a santa hat', others.length > 0 && others.every((d: any) => wearsSantaHat(d.id)));
}
// новогодний декор: ёлка и подарки есть как пропы и спрайты; снег детерминирован и в границах
import { PROP_SPRITES } from '../game/spriteData';
import { snowflakes } from '../game/snow';
import { generateLevel } from '../game/level';
{
  check('tree prop has a sprite', !!PROP_SPRITES.tree && PROP_SPRITES.tree.w === 16);
  check('gifts prop has a sprite', !!PROP_SPRITES.gifts && PROP_SPRITES.gifts.w === 16);
  const a = snowflakes(3.5, 400, 225, 34);
  const b = snowflakes(3.5, 400, 225, 34);
  check('snow is deterministic for the same time', a.length === 34 && a.every((f, i) => f.x === b[i].x && f.y === b[i].y));
  check('snowflakes stay inside the screen horizontally', a.every((f) => f.x >= 0 && f.x < 400));
  check('snow moves over time', snowflakes(4, 400, 225, 34).some((f, i) => f.y !== a[i].y));
  // ёлка и подарки появляются в комнатах с врагами
  const kinds = new Set<string>();
  for (let i = 0; i < 40; i++) for (const p of generateLevel(1 + (i % 6)).props) kinds.add(p.kind);
  check('christmas props appear in generated floors', kinds.has('tree') && kinds.has('gifts'), { kinds: [...kinds] });
}
done('sprites');
