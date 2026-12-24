import { noop, cvStub, check, done } from './stub';
import { Game } from '../game/engine';
import { HEROES } from '../game/heroes';
import { applySettings, resetSettings, sanitizeSettings, DEFAULT_SETTINGS } from '../game/settings';

const g: Game = new Game(cvStub(), cvStub(), HEROES[0], { onDead: noop, onWin: noop, onPerks: noop, onPause: noop });
const anyG = g as any;
g.loadFloor(1);
const p = g.player;

// 1) ходьба: фаза шага растёт, когда идём по свободному месту
const x0 = p.x;
p.x = 200; p.y = 200;
for (let i = 0; i < 60; i++) { (anyG as any).animateWalk(p, 2, 1 / 60); }
check('walk phase advances with distance', p.walkPhase > 3, { phase: p.walkPhase });
check('walk blend rises to 1 while moving', p.walkBlend > 0.95, { blend: p.walkBlend });

// 2) упёрлись в стену (дистанция 0) — фаза стоит, походка гаснет плавно, а не обрывается в 0 за кадр
const ph = p.walkPhase;
anyG.animateWalk(p, 0, 1 / 60);
check('no phase advance when blocked', p.walkPhase === ph, { ph, now: p.walkPhase });
check('blend decays smoothly (not instant)', p.walkBlend > 0.5, { blend: p.walkBlend });
for (let i = 0; i < 120; i++) anyG.animateWalk(p, 0, 1 / 60);
check('blend reaches 0 after standing still', p.walkBlend === 0, { blend: p.walkBlend });
check('walk phase resets to 0 once fully stopped', p.walkPhase === 0);

// 3) кадр походки: 4 кадра у героя-пехотинца
anyG.animateBody(p, 1 / 60);
check('idle animFrame is -1 (rest pose)', p.animFrame === -1, { f: p.animFrame });
p.walkBlend = 1; p.walkPhase = 0.5;
anyG.animateBody(p, 1 / 60);
check('moving produces a valid beat 0..3', p.animFrame >= 0 && p.animFrame <= 3, { f: p.animFrame });

// 4) разворот даёт squash, удар — вздрагивание
p.face = 1; p.aim = Math.PI; p.turnT = 0;
g.keys = {} as any;
anyG.animateBody(p, 0);
check('bodyscale finite', isFinite(p.scaleX) && isFinite(p.scaleY));

// 5) смерть врага: остаётся в массиве, пока доигрывает анимацию
const e = g.enemies.find((e) => !e.dead && e.spawn <= 0);
if (e) {
  anyG.killEnemy(e, true);
  check('dying enemy has dying timer', e.dying > 0 && e.dead, { dying: e.dying });
  for (let i = 0; i < 5; i++) anyG.updateFx(0.01);
  check('dead enemy still present during death anim', g.enemies.includes(e) || e.dying <= 0);
  const before = e.dying;
  e.dying = 0.001;
  g.update(0.05);
  check('after death anim dead enemy is removed', !g.enemies.includes(e), { before });
}

// 6) тряска / частицы / числа урона — уважают настройки
applySettings({ shake: 0, particles: 0, dmgNumbers: false });
g.shakePow = 0; anyG.shake(8);
check('shake 0 disables screen shake', g.shakePow === 0, { s: g.shakePow });
const pc = g.parts.length; anyG.pfx(10, 10, 20, '#fff');
check('particles 0 spawns none', g.parts.length === pc);
const tc = g.texts.length; anyG.text(10, 10, '5', '#fff', 1, 'dmg');
check('dmgNumbers off hides damage numbers', g.texts.length === tc);
resetSettings();
check('reset restores defaults', JSON.stringify(sanitizeSettings({})) === JSON.stringify(DEFAULT_SETTINGS));

// 7) баннер комбо теперь может появиться: множитель растёт на 5-м убийстве подряд
const before = anyG.comboMult();
anyG.streak = 4;
anyG.streakT = 3;
anyG.streak++;
check('comboMult grows at streak 5 (banner precondition)', anyG.comboMult() > before, { before, after: anyG.comboMult() });

// 8) настройки отбрасывают мусор
const s = sanitizeSettings({ sfxVol: 9, musicVol: -3, shake: 'x', muted: 'yes' });
check('settings clamp / reject junk', s.sfxVol === 1 && s.musicVol === 0 && s.shake === DEFAULT_SETTINGS.shake && s.muted === false, s);

done('animation');
