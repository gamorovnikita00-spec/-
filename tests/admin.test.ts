import { check } from './stub';
import { adminGrant, adminUnlockAll, adminReset } from '../game/admin';
import { defaultMeta } from '../game/meta';
import { HEROES } from '../game/heroes';
import { WEAPONS } from '../game/weapons';
import { COSMETICS } from '../game/cosmetics';

const m0 = defaultMeta();
const g = adminGrant(m0, { coins: 1000, sparks: 500, gems: 100 });
check('admin grant adds coins, sparks and gems', g.wallet === 1000 && g.sparks === 500 && g.gems === 100, g);
check('admin grant does not change the original meta', m0.wallet === 0);

const u = adminUnlockAll(m0);
check('admin unlock opens every hero', u.heroes.length === HEROES.length);
check('admin unlock opens every weapon', u.weapons.length === WEAPONS.length);
check('admin unlock opens every cosmetic', u.cosmetics.length === COSMETICS.length);

const r = adminReset();
check('admin reset returns default progress', r.wallet === 0 && r.heroes.join() === defaultMeta().heroes.join());
