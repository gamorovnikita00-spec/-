import { noop, cvStub, check, done } from './stub';
import { Game } from '../game/engine';
import { HEROES } from '../game/heroes';
const g: Game = new Game(cvStub(), cvStub(), HEROES[0], { onDead: noop, onWin: noop, onPerks: noop, onPause: noop });
const anyG = g as any;
let reached = 0, total = 0;
for (let run = 0; run < 30; run++) {
  g.loadFloor(1);
  const r = g.level.rooms.find((r) => r.type === 'combat')!;
  // put a pillar-free test: place player and a chaser on opposite sides of an existing pillar/crate in the room
  const prop = g.props.find((p) => (p.kind === 'pillar' || p.kind === 'crate' || p.kind === 'barrel') && anyG.roomAt(p.x, p.y) === r);
  if (!prop) continue;
  const px = prop.x - 26, py = prop.y;
  const ex = prop.x + 26, ey = prop.y;
  if (anyG.boxBlocked(px, py, 4) || anyG.boxBlocked(ex, ey, 4)) continue;
  total++;
  g.player.x = px; g.player.y = py; g.cam.x = px; g.cam.y = py;
  g.enemies = []; g.bullets = []; g.props = g.props; r.state = 'cleared';
  const e = g.spawnEnemy('goblin', ex, ey, r.id);
  e.spawn = 0; g.enemies = [e];
  g.state = 'playing'; g.player.invuln = 99;
  let minD = 1e9;
  for (let i = 0; i < 60 * 8; i++) { g.player.hp = 9; anyG.update(1 / 60); minD = Math.min(minD, Math.hypot(e.x - g.player.x, e.y - g.player.y)); }
  if (minD < 14) reached++;
}
check('chaser walks around a pillar/crate and reaches the player (30 maps)', total >= 10 && reached / total >= 0.85, { reached, total });

done('obstacles');
