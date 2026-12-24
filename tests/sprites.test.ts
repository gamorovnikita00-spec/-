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

done('sprites');
