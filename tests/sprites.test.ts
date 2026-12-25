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
import { PROP_SPRITES, firstVisibleRow, raster, HERO_SPRITES, ENEMY_SPRITES } from '../game/spriteData';
import { snowflakes } from '../game/snow';
import { headTopY } from '../game/render';
import { generateLevel } from '../game/level';
{
  // шапка ставится на первый видимый пиксель: у скелета и гоблина есть пустые строки сверху
  {
    const r = raster(ENEMY_SPRITES.goblin, 0);
    const top = firstVisibleRow(r.px, r.w, r.h);
    const rowHasPixel = (y: number) => Array.from({ length: r.w }, (_, x) => r.px[(y * r.w + x) * 4 + 3]).some((a) => a > 0);
    check('firstVisibleRow points at a row with a visible pixel', top < r.h && rowHasPixel(top) && (top === 0 || !rowHasPixel(top - 1)), { top });
    const e = raster(PROP_SPRITES.tree, 0);
    check('tree sprite top row is the first visible row', firstVisibleRow(e.px, e.w, e.h) === 0, { top: firstVisibleRow(e.px, e.w, e.h) });
    const blank = new Uint8ClampedArray(4 * 3 * 3);
    check('an empty raster returns 0', firstVisibleRow(blank, 3, 3) === 0);
    const one = new Uint8ClampedArray(4 * 3 * 3); one[(2 * 3 + 1) * 4 + 3] = 255;
    check('the first row with alpha is returned', firstVisibleRow(one, 3, 3) === 2);
  }
  check('hero sprite raster is available for head detection', !!raster(HERO_SPRITES.knight, 0).px);
  check('tree prop has a sprite', !!PROP_SPRITES.tree && PROP_SPRITES.tree.w === 16);
  check('gifts prop has a sprite', !!PROP_SPRITES.gifts && PROP_SPRITES.gifts.w === 16);
  const a = snowflakes(3.5, 400, 225, 34);
  const b = snowflakes(3.5, 400, 225, 34);
  // шапка: верх головы совпадает с тем, куда рисует drawSpr (холст на 1 px ниже с контуром)
  {
    const sp = { h: 18, pad: 1, headY: 0 };
    check('head top is one pixel below the canvas top (outline pad)', headTopY(100, sp, 1) === 83, { y: headTopY(100, sp, 1) });
    check('head top scales with sprite scale', headTopY(100, sp, 2) === 66, { y: headTopY(100, sp, 2) });
    check('head top respects empty rows above the head', headTopY(100, { h: 18, pad: 1, headY: 3 }, 1) === 86);
  }
  check('snow is deterministic for the same time', a.length === 34 && a.every((f, i) => f.x === b[i].x && f.y === b[i].y));
  check('snowflakes stay inside the screen horizontally', a.every((f) => f.x >= 0 && f.x < 400));
  check('snow moves over time', snowflakes(4, 400, 225, 34).some((f, i) => f.y !== a[i].y));
  // ёлка и подарки появляются в комнатах с врагами
  const kinds = new Set<string>();
  for (let i = 0; i < 40; i++) for (const p of generateLevel(1 + (i % 6)).props) kinds.add(p.kind);
  check('christmas props appear in generated floors', kinds.has('tree') && kinds.has('gifts'), { kinds: [...kinds] });
}
done('sprites');
