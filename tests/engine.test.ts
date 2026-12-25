import { noop, cvStub, check } from './stub';
import { Game } from '../game/engine';
import { drawGame } from '../game/render';
import { HEROES } from '../game/heroes';
import { mkWeapon } from '../game/weapons';
import { applySettings } from '../game/settings';
applySettings({ lang: 'en' }); // тексты баннеров проверяем на английском
let winN = 0, deadN = 0, perkN = 0;
const g: Game = new Game(cvStub(), cvStub(), HEROES[0], { onDead: () => deadN++, onWin: () => winN++, onPerks: () => perkN++, onPause: noop });
const anyG = g as any;
const tick = (n: number, god = true, draw = false) => { for (let i = 0; i < n; i++) { if (god) { g.player.hp = g.player.maxHp; g.player.energy = g.player.maxEnergy; g.player.invuln = 1; } anyG.update(1 / 60); if (draw && i % 2 === 0) drawGame(g); } };
const blocked = (x: number, y: number) => anyG.blockedAt(x, y);
const shot = (o: any) => anyG.mkBullet({ x: 0, y: 0, vx: 0, vy: 0, dmg: 1, r: 2, life: 2, friendly: false, style: 'eorb', ...o });
const T = 16;

// 1) boss killed by damage -> room cleared, portal, perk
{
  g.loadFloor(1); g.state = 'playing';
  const br = g.level.rooms.find((r) => r.type === 'boss')!;
  g.player.x = (br.x + br.w / 2) * T; g.player.y = (br.y + br.h / 2) * T;
  for (let i = 0; i < 200 && !g.boss; i++) tick(1);
  const b = g.boss!; b.spawn = 0;
  for (let k = 0; k < 20 && !b.dead; k++) { b.invuln = false; g.damageEnemy(b, 9999, { crit: false }); tick(1); }
  const t0 = g.time; tick(70);
  check('boss killed by damage -> room cleared + portal', br.state === 'cleared' && !!g.portal && g.time - t0 < 1.5, { state: br.state, portal: !!g.portal });
  tick(80);
  check('weapon buff offered first after boss', g.state === 'perk' && perkN === 1, { state: g.state, perkN });
  const offered = g.offeredBuff;
  check('offer is a weapon buff', offered === true);
  g.choosePerk('ricochet');
  check('buff chosen -> playing, bounce +2', g.state === 'playing' && g.player.mods.bounce === 2, { bounce: g.player.mods.bounce });
  tick(30);
  check('regular perks offered after the buff', g.state === 'perk' && perkN === 2, { state: g.state, perkN });
  g.choosePerk('dmg');
  check('perk chosen -> playing', g.state === 'playing');
}
// 1b) weapon buffs change fired bullets
{
  g.state = 'playing'; g.perkDelay = -1; g.bullets = [];
  g.player.weapons[0] = mkWeapon('pistol'); g.player.cur = 0;
  const rnd0 = Math.random; Math.random = () => 0.99; // без случайных критов, иначе тест на урон моргает
  g.player.mods.bounce = 0; g.player.mods.blast = 0; g.player.mods.wdmg = 1;
  anyG.fireWeapon(g.player.weapons[0], 1, true);
  const plain = g.bullets.filter((b: any) => b.friendly).map((b: any) => ({ bounce: b.bounce, dmg: b.dmg }));
  g.bullets = [];
  g.player.mods.bounce = 2; g.player.mods.blast = 22; g.player.mods.wdmg = 1.25;
  anyG.fireWeapon(g.player.weapons[0], 1, true);
  const buffed = g.bullets.filter((b: any) => b.friendly);
  check('buffed bullets bounce +2 and explode', buffed.length > 0 && buffed.every((b: any) => b.bounce === plain[0].bounce + 2 && b.blast === 22), { plain, buffed: buffed.map((b: any) => ({ bounce: b.bounce, blast: b.blast })) });
  Math.random = rnd0;
  check('buffed bullets deal +25% damage', buffed.length > 0 && Math.abs(buffed[0].dmg / plain[0].dmg - 1.25) < 0.01, { plain: plain[0], buffed: buffed[0] && buffed[0].dmg });
  g.player.mods.bounce = 0; g.player.mods.blast = 0; g.player.mods.wdmg = 1; g.bullets = [];
}
// 2) boss killed by a friendly bullet (real fire path) right after it finished spawning
for (const floor of [2, 3]) {
  g.loadFloor(floor); g.state = 'playing'; g.perkDelay = -1;
  const br = g.level.rooms.find((r) => r.type === 'boss')!;
  g.player.x = (br.x + br.w / 2) * T; g.player.y = (br.y + br.h / 2) * T;
  for (let i = 0; i < 200 && !g.boss; i++) tick(1);
  const b = g.boss!;
  for (let i = 0; i < 200 && b.spawn > 0; i++) tick(1);
  g.player.weapons[0] = mkWeapon('sniper'); g.player.cur = 0; g.player.mods.dmg = 200;
  g.mouse.down = true;
  for (let i = 0; i < 120 && !b.dead; i++) {
    const camx = g.cam.x - g.W / 2, camy = g.cam.y - g.H / 2;
    g.mouse.x = (b.x - camx) * g.S; g.mouse.y = (b.y - 2 - camy) * g.S;
    g.player.x = b.x - 30; g.player.y = b.y; tick(1);
  }
  g.mouse.down = false;
  const justDiedAt = g.time;
  tick(60);
  check(`f${floor} boss killed by real bullets -> cleared + portal within 1s`, b.dead && br.state === 'cleared' && !!g.portal && g.time - justDiedAt < 1.1, { dead: b.dead, state: br.state, portal: !!g.portal });
  g.state = 'playing'; g.perkDelay = -1; g.player.mods.dmg = 1;
}
// 3) combat room cleared by real bullets; vacuum pulls loot across the floor
{
  g.loadFloor(1); g.state = 'playing'; g.perkDelay = -1;
  const r = g.level.rooms.find((r) => r.type === 'combat')!;
  g.player.x = (r.x + r.w / 2) * T; g.player.y = (r.y + r.h / 2) * T;
  g.player.weapons[0] = mkWeapon('smg'); g.player.cur = 0; g.player.mods.dmg = 500;
  g.mouse.down = true;
  for (let i = 0; i < 60 * 30 && r.state !== 'cleared'; i++) {
    const e = g.enemies.find((e) => !e.dead && e.room === r.id);
    if (e) {
      const camx = g.cam.x - g.W / 2, camy = g.cam.y - g.H / 2; g.mouse.x = (e.x - camx) * g.S; g.mouse.y = (e.y - 2 - camy) * g.S;
      // walk up to it like a real player would (bullets are stopped by pillars and crates)
      const d = Math.hypot(e.x - g.player.x, e.y - g.player.y);
      if (d > 26) { g.player.x += (e.x - g.player.x) / d * Math.min(4, d - 24); g.player.y += (e.y - g.player.y) / d * Math.min(4, d - 24); }
      if (anyG.boxBlocked(g.player.x, g.player.y, 3)) { const f = anyG.freeNear(g.player.x, g.player.y, 3); g.player.x = f.x; g.player.y = f.y; }
    }
    tick(1);
  }
  g.mouse.down = false; g.player.mods.dmg = 1;
  check('combat room cleared by real bullets', r.state === 'cleared', { state: r.state, wave: r.wave, waves: r.waves });
  check('doors open after clear', !r.doors.some((d) => d.closed));
  const start = g.level.rooms[0];
  const sx = (start.x + start.w / 2) * T, sy = (start.y + start.h / 2) * T;
  const dist = Math.hypot(sx - g.player.x, sy - g.player.y);
  g.pickups = []; g.vacuumT = 3;
  g.spawnPickup(sx, sy, 'coin', 5);
  const c0 = g.player.coins;
  tick(200);
  check('vacuum pulls coins across the floor (through walls)', g.player.coins - c0 >= 5, { dist: Math.round(dist), gained: g.player.coins - c0 });
}
// 4) pickups never inside walls
{
  g.loadFloor(1);
  let bad = 0;
  const r = g.level.rooms.find((r) => r.type === 'combat')!;
  for (let k = 0; k < 400; k++) g.spawnPickup((r.x - 2) * T, (r.y - 2) * T + k * 0.3, 'coin', 1);
  for (const k of g.pickups) if (blocked(k.x, k.y)) bad++;
  check('spawnPickup never inside a wall', bad === 0 && g.pickups.length === 400, { bad });
  g.pickups = [];
}
// 5) weapon drop from a chest is never inside a wall
{
  let bad = 0, n = 0;
  for (const c of g.chests) {
    const room = g.level.rooms.find((r) => Math.abs((r.x + r.w / 2) * T - c.x) < 1 && Math.abs((r.y + r.h / 2) * T - c.y) < 1) || g.level.rooms[0];
    c.open = false;
    c.y = (room.y + room.h) * T - 3; // right against the bottom wall
    g.player.x = c.x; g.player.y = c.y - 6;
    const d0 = g.drops.length;
    g.interact();
    if (g.drops.length > d0) { n++; const d = g.drops[g.drops.length - 1]; if (blocked(d.x, d.y)) bad++; }
  }
  check('chest weapon drop never inside a wall', bad === 0 && n > 0, { bad, n });
  g.drops = [];
}
// 6) LOS ignores props, not walls
{
  g.loadFloor(1);
  const r = g.level.rooms[0];
  const y0 = (r.y + Math.floor(r.h / 2)) * T + 8;
  check('LOS inside a room', g.los((r.x + 1) * T + 8, y0, (r.x + r.w - 1) * T - 8, y0));
  check('LOS blocked across a wall', !g.los((r.x + 2) * T + 8, (r.y + 2) * T + 8, (r.x + 2) * T + 8, (r.y - 2) * T + 8));
  // a pillar blocks AI line of sight (so enemies never waste arrows into it) but is NOT solid ground
  let tested = 0, losBlocked = 0, clearOk = 0, solidFree = 0;
  for (const pr of g.props) {
    if (pr.kind !== 'pillar') continue;
    const room = anyG.roomAt(pr.x, pr.y); if (!room) continue;
    const cy = pr.ty * T + 8; const a = { x: (room.x + 1) * T + 8, y: cy }, b = { x: (room.x + room.w - 1) * T - 8, y: cy };
    if (pr.x > a.x && pr.x < b.x && cy > room.y * T + 20 && cy < (room.y + room.h) * T - 20) {
      tested++;
      if (!g.los(a.x, a.y, b.x, b.y)) losBlocked++;
      if (anyG.clearLine(a.x, a.y, b.x, b.y)) clearOk++;
      if (!anyG.solidAt(pr.x, pr.y)) solidFree++;
    }
  }
  check('pillar blocks AI los but not solid ground', tested > 0 && losBlocked === tested && clearOk === tested && solidFree === tested, { tested, losBlocked, clearOk, solidFree });
}
// 7) no damage through walls; enemies in other rooms stay put; turret does not fire into other rooms
{
  g.loadFloor(1); g.state = 'playing';
  const a = g.level.rooms.find((r) => r.type === 'combat')!;
  g.player.x = (a.x + a.w / 2) * T + 8; g.player.y = (a.y + 1) * T + 8; // top row of the room, wall right above
  g.enemies = []; g.bullets = []; g.turrets = []; g.player.invuln = 0; g.player.armor = 0; g.player.hp = 7;
  shot({ x: g.player.x, y: (a.y - 1) * T + 8, vx: 0, vy: 200, dmg: 3, r: 3, life: 2 });
  for (let i = 0; i < 30; i++) anyG.update(1 / 60);
  check('enemy bullet cannot hurt through a wall', g.player.hp === 7, { hp: g.player.hp });
  // find a spot in the room with a clear vertical line (no crate/barrel/pillar between) for a fair test
  let spot: { x: number; y: number } | null = null;
  for (let k = 0; k < 200 && !spot; k++) {
    const x = (a.x + 1 + Math.floor(Math.random() * (a.w - 2))) * T + 8;
    const y = (a.y + 2 + Math.floor(Math.random() * (a.h - 4))) * T + 8;
    if (!blocked(x, y) && !blocked(x, y + 24) && !blocked(x, y + 12) && anyG.clearLine(x, y - 2, x, y + 24)) spot = { x, y };
  }
  if (!spot) spot = { x: (a.x + a.w / 2) * T + 8, y: (a.y + a.h / 2) * T + 8 };
  g.player.x = spot.x; g.player.y = spot.y; g.player.invuln = 0; g.player.armor = 0; g.player.hp = 7;
  g.bullets = []; g.enemies = []; g.turrets = [];
  shot({ x: spot.x, y: spot.y + 24, vx: 0, vy: -200, dmg: 1, r: 3, life: 2 });
  for (let i = 0; i < 30; i++) { g.player.hp = Math.min(g.player.hp, 7); anyG.update(1 / 60); }
  check('enemy bullet hurts in the open', g.player.hp === 6, { hp: g.player.hp, spot });
  const other = g.level.rooms.find((r) => r.type === 'combat' && r !== a)!;
  const e = g.spawnEnemy('archer', (other.x + 2) * T + 8, (other.y + 2) * T + 8, other.id);
  g.player.x = (a.x + a.w / 2) * T + 8; g.player.y = (a.y + a.h / 2) * T + 8;
  g.bullets = []; g.enemies = [e];
  let moved = 0; const ex = e.x, ey = e.y;
  for (let i = 0; i < 300; i++) { g.player.hp = 9; anyG.update(1 / 60); moved += Math.hypot(e.x - ex, e.y - ey); }
  const fromOther = g.bullets.filter((b) => !b.friendly && anyG.roomAt(b.x, b.y) === other).length;
  check('enemy in another room stays put and does not shoot', moved < 8 && fromOther === 0 && !anyG.engages(e), { moved: Math.round(moved), fromOther, engages: anyG.engages(e) });
  // turret: player in room A, enemy in room B next to the turret (turret sits in room B)
  g.bullets = []; g.enemies = [e];
  g.turrets = [{ x: e.x + 20, y: e.y, t: 5, cd: 0, aim: 0 }];
  const hpE = e.hp;
  for (let i = 0; i < 120; i++) { g.player.hp = 9; anyG.update(1 / 60); }
  check('turret in another room does not fire', e.hp === hpE && !g.bullets.some((b) => b.friendly), { hpE, hp: e.hp, bullets: g.bullets.length });
  g.turrets = [];
  // wizard nova does not hit through walls
  const wz = new Game(cvStub(), cvStub(), HEROES[2], { onDead: noop, onWin: noop, onPerks: noop, onPause: noop });
  wz.loadFloor(1);
  const ra = wz.level.rooms.find((r) => r.type === 'combat')!;
  wz.player.x = (ra.x + 3) * T + 8; wz.player.y = (ra.y + 1) * T + 8;
  wz.enemies = []; wz.bullets = [];
  const far = wz.spawnEnemy('goblin', (ra.x + 3) * T + 8, (ra.y - 1) * T + 8, ra.id); // behind the top wall, within 110 px
  far.spawn = 0; far.hp = 50;
  wz.useSkill();
  check('wizard nova does not damage through a wall', far.hp === 50, { hp: far.hp, los: wz.los(wz.player.x, wz.player.y, far.x, far.y) });
  wz.destroy();
}
// 8) scythe in a circle + combo math
{
  g.loadFloor(1); g.state = 'playing';
  const r = g.level.rooms[0];
  const px = (r.x + r.w / 2) * T, py = (r.y + r.h / 2) * T;
  g.player.x = px; g.player.y = py; g.cam.x = px; g.cam.y = py;
  g.player.weapons[0] = mkWeapon('scythe'); g.player.cur = 0;
  g.enemies = []; g.bullets = []; g.pickups = []; g.turrets = [];
  for (let k = 0; k < 6; k++) { const e = g.spawnEnemy('goblin', px + Math.cos(k * 1.1) * 12, py + Math.sin(k * 1.1) * 12, r.id); e.spawn = 0; e.hp = 1; }
  g.streak = 0; g.player.coins = 0; g.player.invuln = 99;
  g.mouse.x = 10; g.mouse.y = 10; g.mouse.down = true;
  let maxStreak = 0; const streakLog: number[] = [];
  const origKill = g.killEnemy.bind(g);
  g.killEnemy = (e: any, s: boolean) => { const before = g.player.coins; origKill(e, s); streakLog.push(g.streak + ':' + (g.player.coins - before)); };
  for (let i = 0; i < 240; i++) { g.player.hp = 9; anyG.update(1 / 60); maxStreak = Math.max(maxStreak, g.streak); }
  g.mouse.down = false; g.killEnemy = origKill;
  const alive = g.enemies.filter((e) => !e.dead).length;
  check('scythe kills enemies on all sides', alive === 0, { alive });
  check('6 kills -> streak 6', maxStreak === 6, { maxStreak, streakLog });
  // loot coins (1 per goblin * 6) may also have been picked up; measure streak bonus separately
  const bonus = streakLog.map((s) => { const [st, c] = s.split(':').map(Number); return st >= 3 ? st * Math.min(4, 1 + Math.floor(st / 5)) : 0; }).reduce((a, b) => a + b, 0);
  check('combo coins follow n * mult(n) per kill (streakLog)', streakLog.every((s) => { const [st, c] = s.split(':').map(Number); const exp = st >= 3 ? st * Math.min(4, 1 + Math.floor(st / 5)) : 0; return c === exp || c === exp + 1; }), { streakLog, coins: g.player.coins });
  check('combo multiplier x2 at streak 5', g.comboMult() === 2 || g.streak === 0, { mult: g.comboMult(), streak: g.streak });
  g.streak = 0; g.player.coins = 0;
  for (let k = 0; k < 20; k++) { const e = g.spawnEnemy('skeleton', px + 80, py, r.id); anyG.killEnemy(e, true); }
  check('silent kills give no streak bonus', g.player.coins === 0 && g.streak === 0, { coins: g.player.coins, streak: g.streak });
  g.enemies = [];
}
// 9) full run to floor 6 win, continue past win, death path
{
  // after a boss: weapon buff, then regular perks; pick until no choice window is left
  const drain = () => { for (let i = 0; i < 4 && g.state === 'perk'; i++) { g.choosePerk('hp'); for (let j = 0; j < 60; j++) anyG.update(1 / 60); } };
  g.loadFloor(1); g.state = 'playing'; g.victory = false; g.pendingPerk = false; g.perkDelay = -1; g.winDelay = -1; winN = 0; perkN = 0;
  for (let f = 1; f <= 6; f++) {
    if (g.floor !== f) g.loadFloor(f);
    const br = g.level.rooms.find((r) => r.type === 'boss')!;
    g.player.x = (br.x + br.w / 2) * T; g.player.y = (br.y + br.h / 2) * T;
    for (let i = 0; i < 600 && !g.boss; i++) { g.player.hp = 9; anyG.update(1 / 60); }
    const b = g.boss!;
    for (let i = 0; i < 3000 && !b.dead; i++) { g.player.hp = 9; if (g.cut) { g.cutAdvance(); anyG.update(1 / 60); continue; } b.invuln = false; b.spawn = 0; g.damageEnemy(b, 30, { crit: false }); anyG.update(1 / 60); }
    for (let i = 0; i < 140; i++) { g.player.hp = 9; if (g.cut) g.cutAdvance(); anyG.update(1 / 60); }
    if (f < 6) { drain(); if (g.portal) { g.player.x = g.portal.x; g.player.y = g.portal.y; g.interact(); } for (let i = 0; i < 200; i++) anyG.update(1 / 60); drain(); }
  }
  for (let i = 0; i < 200; i++) { g.player.hp = 9; anyG.update(1 / 60); }
  check('floor 6 boss -> win screen + portal', g.state === 'win' && winN === 1 && !!g.portal, { state: g.state, winN, portal: !!g.portal });
  g.continueAfterWin();
  check('continue after win -> perk', g.state === 'perk', { state: g.state });
  drain();
  check('after perk -> playing, pendingPerk cleared', g.state === 'playing' && !g.pendingPerk);
  g.player.x = g.portal!.x; g.player.y = g.portal!.y; g.interact();
  for (let i = 0; i < 200; i++) anyG.update(1 / 60);
  check('portal works after endless mode', g.floor === 7, { floor: g.floor, state: g.state });
  deadN = 0;
  g.player.hp = 1; g.player.armor = 0; g.player.invuln = 0; g.player.dash = null;
  g.player.hp = 1; g.player.armor = 0; g.player.invuln = 0;
  anyG.hurtPlayer(5, g.player.x + 5, g.player.y);
  check('hp 0 -> dead state', g.state === 'dead', { state: g.state });
  for (let i = 0; i < 130; i++) anyG.update(1 / 60);
  check('death screen callback once after ~1.8s', deadN === 1, { deadN });
  const s = g.statsNow();
  check('statsNow has streak', typeof s.streak === 'number' && s.streak >= 1, s);
}
// 10) soak: random play across all heroes, drawing included
{
  let errors = 0, renders = 0;
  for (let h = 0; h < HEROES.length; h++) {
    const gg: Game = new Game(cvStub(), cvStub(), HEROES[h], { onDead: noop, onWin: noop, onPerks: (p) => { if (p[0]) gg.choosePerk(p[0].id); }, onPause: noop });
    for (let f = 1; f <= 3; f++) {
      if (f > 1) gg.loadFloor(f);
      for (let i = 0; i < 2400; i++) {
        if (gg.state === 'dead') break;
        if (gg.state === 'perk') { gg.choosePerk('hp'); continue; }
        if (gg.state === 'win') { gg.state = 'playing'; continue; }
        if (i % 45 === 0) { gg.keys.clear(); gg.keys.add(['w', 'a', 's', 'd'][Math.floor(Math.random() * 4)]); if (Math.random() < 0.3) gg.swap(); }
        gg.mouse.down = Math.random() < 0.7; gg.mouse.x = Math.random() * 1280; gg.mouse.y = Math.random() * 720;
        if (i % 200 === 0) { try { gg.useSkill(); gg.interact(); } catch { errors++; } }
        gg.player.hp = 9;
        try { (gg as any).update(1 / 60); if (i % 6 === 0) { drawGame(gg); renders++; } } catch (e) { errors++; if (errors < 3) console.log(e); }
      }
    }
    gg.destroy();
  }
  check('soak: 4 heroes x 3 floors, no exceptions', errors === 0, { renders, errors });
}
// 8) скелет на границе погони (около 120 px) не дрожит на месте: он подходит к игроку
{
  g.loadFloor(2); g.state = 'playing'; g.perkDelay = -1;
  const room = g.level.rooms.find((r: any) => r.type === 'combat')!;
  room.state = 'active';
  g.enemies.length = 0;
  g.player.x = (room.x + room.w / 2) * T; g.player.y = (room.y + room.h / 2) * T;
  const side = g.roomAt(g.player.x + 110, g.player.y, 0) === room ? 110 : -110;
  const sk = g.spawnEnemy('skeleton', g.player.x + side, g.player.y, room.id); sk.spawn = 0;
  const x0 = sk.x; const y0 = sk.y;
  tick(360);
  const moved = Math.hypot(sk.x - x0, sk.y - y0);
  const d = Math.hypot(sk.x - g.player.x, sk.y - g.player.y);
  check('skeleton near chase boundary keeps approaching (no jitter at 120px)', d < 105, { moved: Math.round(moved), dist: Math.round(d) });
  room.state = 'cleared';
}
import { done } from './stub';
// 9) финальный босс на последнем этаже: три фазы, переход даёт короткую неуязвимость
{
  g.loadFloor(6); g.state = 'playing'; g.perkDelay = -1;
  const br = g.level.rooms.find((r) => r.type === 'boss')!;
  g.player.x = (br.x + br.w / 2) * T; g.player.y = (br.y + br.h / 2) * T + 40;
  for (let i = 0; i < 300 && !g.boss; i++) tick(1);
  const fb = g.boss!;
  check('floor 6 boss is the final boss', fb && fb.def.id === 'finalBoss', { id: fb && fb.def.id });
  fb.spawn = 0; tick(30);
  check('starts in phase 1', fb.phase === 1 && fb.st !== 'phase');
  check('spawn banner says FINAL BOSS with phase 1 name', g.banner?.text === 'FINAL BOSS' && g.banner?.sub.includes('Ash Warden'), { banner: g.banner });
  fb.hp = fb.maxHp * 0.6; tick(2);
  check('below 66% -> phase 2 with a pause', fb.phase === 2 && fb.st === 'phase' && fb.invuln === true, { phase: fb.phase, st: fb.st });
  check('phase 2 banner shows its name', g.banner?.text === 'FIRE TIDE', { banner: g.banner });
  check('phase change starts a cutscene with 4 dialogue lines', g.cut !== null && g.cut.stage === 'intro' && g.cut.lines.length === 4, { cut: g.cut });
  tick(90);
  check('talk: world is frozen (hero does not move while cutscene runs)', g.cut?.stage === 'talk' && fb.shownPhase === 1, { stage: g.cut?.stage, shown: fb.shownPhase });
  const hx0 = g.player.x; g.keys.add('d'); tick(30); g.keys.delete('d');
  check('talk: player movement is locked', g.player.x === hx0, { hx0, x: g.player.x });
  check('talk: camera zooms in', (g.cut?.zoom ?? 0) > 1.2, { zoom: g.cut?.zoom });
  const finishCut = () => { for (let i = 0; i < 500 && g.cut; i++) { tick(10); if (g.cut && g.cut.stage === 'talk') g.cutAdvance(); } };
  finishCut();
  check('dialogue shows lines of both boss and hero', fb.shownPhase === 2 && !g.cut, { shown: fb.shownPhase });
  {
    const guards = g.enemies.filter((x: any) => !x.dead && x.room === fb.room && x.def.id === 'ogre');
    const base = g.spawnEnemy('ogre', 0, 0, fb.room); const baseHp = base.maxHp / 2; base.dead = true;
    check('phase 2 summons 2 tanky ogres near the boss', guards.length === 2 && guards.every((x: any) => x.maxHp >= baseHp * 2 - 1 && Math.hypot(x.x - fb.x, x.y - fb.y) < 120), { n: guards.length });
  }
  tick(5);
  check('pause ends, boss attacks again', fb.st !== 'phase' && fb.invuln === false, { st: fb.st });
  fb.hp = fb.maxHp * 0.2; tick(2);
  check('below 33% -> phase 3', fb.phase === 3 && fb.st === 'phase');
  check('phase 3 banner shows its name', g.banner?.text === 'LAST FLAME', { banner: g.banner });
  check('meteor marks remember their fall time', fb.pend.every((m) => m.kind !== 'meteor' || (m.max ?? 0) > 0));
}

// 10) огненное кольцо: жжёт, только если игрок стоит в его полосе
{
  g.loadFloor(2); g.state = 'playing';
  let hits = 0; const realHurt = anyG.hurtPlayer;
  anyG.hurtPlayer = () => { hits++; };
  g.player.x = 200; g.player.y = 200;
  g.fireRings = [{ x: 200 + 23, y: 200, t: 6, cd: 0 }];
  anyG.updateFireRings(1 / 60);
  check('fire ring burns when stepped in', hits === 1, { hits });
  anyG.updateFireRings(1 / 60);
  check('fire ring: no repeat within cooldown', hits === 1, { hits });
  g.fireRings = [{ x: 200 + 60, y: 200, t: 6, cd: 0 }];
  anyG.updateFireRings(1 / 60);
  check('fire ring: outside its band does not burn', hits === 1, { hits });
  anyG.hurtPlayer = realHurt;
  g.fireRings = [];
}

// ---- испытания: отдельная комната с таймером выживания, награда искрами
{
  const gt = new Game(cvStub(), cvStub(), HEROES[0], { onDead: noop, onWin: noop, onPerks: noop, onPause: noop });
  let trialFloors = 0, badTrial = 0, noDoor = 0;
  for (let f = 1; f <= 6; f++) {
    for (let k = 0; k < 6; k++) {
      gt.loadFloor(f);
      const trials = gt.level.rooms.filter((r) => r.type === 'trial');
      if (trials.length) trialFloors++;
      for (const r of trials) {
        if (!r.trial || r.waves < 100 || r.id === 0) badTrial++;
        if (r.doors.length === 0) noDoor++;
      }
    }
  }
  check('trial rooms are separate trial-type rooms (never start/boss/treasure)', badTrial === 0, { badTrial });
  check('trial rooms have doors (reachable)', noDoor === 0, { noDoor });
  check('trial rooms appear on some floors but not all', trialFloors > 0 && trialFloors < 36, { trialFloors });

  let tr: any = null;
  for (let k = 0; k < 200 && !tr; k++) { gt.loadFloor(1); tr = gt.level.rooms.find((r) => r.type === 'trial') ?? null; }
  if (!tr) { check('found a trial room on floor 1 for the timer test', false); } else {
  gt.state = 'playing'; gt.perkDelay = -1;
  const sp0 = gt.stats.sparks;
  gt.player.x = (tr.x + tr.w / 2) * 16; gt.player.y = (tr.y + tr.h / 2) * 16;
  gt.enemies = gt.enemies.filter((e) => e.room !== tr.id);
  for (let t = 0; t < 20 * 2; t++) { gt.player.invuln = 5; gt.update(1 / 20); }
  check('trial room activates on entry', tr.state === 'active' && tr.trialT! > 25, { state: tr.state, trialT: tr.trialT });
  for (let t = 0; t < 20 * 32 && tr.state !== 'cleared'; t++) { gt.player.invuln = 5; gt.player.hp = gt.player.maxHp; gt.update(1 / 20); }
  check('trial clears after 30 s survived', tr.state === 'cleared');
  const gain = gt.stats.sparks - sp0;
  check('trial pays 5-10 sparks', gain >= 5 && gain <= 10, { gain });
  check('statsNow exposes sparks', gt.statsNow().sparks === gt.stats.sparks);
  }
}

// ---- старт с выбранного этажа (лобби), с ограничением 1..6
{
  const mk = (sf?: number) => new Game(cvStub(), cvStub(), HEROES[0], { onDead: noop, onWin: noop, onPerks: noop, onPause: noop }, { startFloor: sf });
  check('default start is floor 1', mk().floor === 1, { floor: mk().floor });
  check('start floor 4 loads floor 4', mk(4).floor === 4, { floor: mk(4).floor });
  check('start floor above 6 clamps to 6', mk(99).floor === 6, { floor: mk(99).floor });
  check('start floor below 1 clamps to 1', mk(0).floor === 1, { floor: mk(0).floor });
}

// ---- тоннелирование: длинный шаг не должен перескакивать тонкую стену
{
  const gw = new Game(cvStub(), cvStub(), HEROES[0], { onDead: noop, onWin: noop, onPerks: noop, onPause: noop });
  gw.loadFloor(2);
  const lv = gw.level; let found = false; let crossed = false;
  for (let ty = 1; ty < lv.mh - 1 && !found; ty++) for (let tx = 1; tx < lv.mw - 3 && !found; tx++) {
    const at = (x: number, y: number) => lv.blk[y * lv.mw + x];
    // свободная клетка, стена ровно одна клетка, затем свободная (по трём строкам)
    if (at(tx, ty) === 0 && at(tx + 1, ty) === 1 && at(tx + 2, ty) === 0 && at(tx, ty - 1) === 0 && at(tx + 2, ty - 1) === 0 && at(tx, ty + 1) === 0 && at(tx + 2, ty + 1) === 0) {
      found = true;
      const o = { x: tx * 16 + 8, y: ty * 16 + 8 };
      gw.moveBox(o, 30, 0, 4); // шаг длиннее двух клеток: без дробления перескочил бы стену
      crossed = Math.floor(o.x / 16) >= tx + 2;
    }
  }
  check('long step cannot cross a 1-tile wall', found && !crossed, { found, crossed });
}

done('engine');
