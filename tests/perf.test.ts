import { noop, cvStub, check, done } from './stub';
import { Game } from '../game/engine';
import { drawGame } from '../game/render';
import { HEROES } from '../game/heroes';
const g: Game = new Game(cvStub(), cvStub(), HEROES[3], { onDead: noop, onWin: noop, onPerks: noop, onPause: noop });
const anyG = g as any;
g.loadFloor(5);
const r = g.level.rooms.find((r) => r.type === 'combat')!;
g.player.x = (r.x + r.w / 2) * 16; g.player.y = (r.y + r.h / 2) * 16;
// dense fight: many enemies, bullets, particles
g.enemies = [];
for (let i = 0; i < 26; i++) { const x = (r.x + 2 + Math.random() * (r.w - 4)) * 16, y = (r.y + 2 + Math.random() * (r.h - 4)) * 16; if (!anyG.boxBlocked(x, y, 4)) { const e = g.spawnEnemy(['goblin', 'archer', 'slime', 'skeleton', 'bat', 'mage', 'ogre'][i % 7], x, y, r.id); e.spawn = 0; } }
for (let i = 0; i < 120; i++) anyG.mkBullet({ x: g.player.x + (Math.random() - 0.5) * 200, y: g.player.y + (Math.random() - 0.5) * 200, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, dmg: 1, life: 2, friendly: i % 2 === 0 });
for (let i = 0; i < 400; i++) g.parts.push({ x: g.player.x + (Math.random() - 0.5) * 300, y: g.player.y + (Math.random() - 0.5) * 300, vx: 10, vy: 10, life: 2, max: 2, color: '#fff', size: 1, grav: 0, fric: 1, glow: true });
g.mouse.down = true; g.player.hp = 99;
const N = 3000;
const t0 = Date.now(); let upd = 0, drw = 0;
for (let i = 0; i < N; i++) {
  g.player.hp = 99; g.player.energy = 999; g.player.invuln = 1;
  const a = Date.now(); anyG.update(1 / 60); upd += Date.now() - a;
  const b = Date.now(); drawGame(g); drw += Date.now() - b;
  g.mouse.x = 300 + Math.sin(i * 0.1) * 200; g.mouse.y = 200 + Math.cos(i * 0.07) * 100;
}
const dt = Date.now() - t0;
const perFrame = dt / N;
console.log('enemies', g.enemies.length, 'bullets', g.bullets.length, 'parts', g.parts.length, 'texts', g.texts.length);
console.log(`${N} frames in ${dt} ms -> ${perFrame.toFixed(4)} ms/frame (update ${(upd / N).toFixed(4)}, draw ${(drw / N).toFixed(4)}) — budget at 60 fps is 16.6 ms/frame`);
// generous threshold: the real cost is canvas rasterisation, which is stubbed here
check('dense fight stays well under the 16.6 ms frame budget', perFrame < 4, { perFrame: +perFrame.toFixed(4) });
done('perf');
