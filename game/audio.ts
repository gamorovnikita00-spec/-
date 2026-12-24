import { getSettings } from './settings';

let ac: AudioContext | null = null;
let master: GainNode | null = null;
let sfxBus: GainNode | null = null;
export let muted = false;
let sfxVol = 0.8;
let musicVol = 0.6;
let noiseBuf: AudioBuffer | null = null;
const lastPlay: Record<string, number> = {};

export function setMuted(m: boolean) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.35;
}

// громкость эффектов и музыки раздельная — ползунки в настройках
export function setSfxVolume(v: number) {
  sfxVol = Math.max(0, Math.min(1, v));
  if (sfxBus) sfxBus.gain.value = sfxVol;
}

export function setMusicVolume(v: number) {
  musicVol = Math.max(0, Math.min(1, v));
  if (musicBus) musicBus.gain.value = 0.5 * musicVol;
}

export function initAudio() {
  if (ac) {
    if (ac.state === 'suspended') ac.resume();
    return;
  }
  const st = getSettings();
  muted = st.muted; sfxVol = st.sfxVol; musicVol = st.musicVol;
  try {
    ac = new (window.AudioContext || (window as any).webkitAudioContext)();
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.35;
    master.connect(ac.destination);
    sfxBus = ac.createGain();
    sfxBus.gain.value = sfxVol;
    sfxBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch {
    ac = null;
  }
}

function tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
  if (!ac || !master) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g);
  g.connect(sfxBus || master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, f0: number, f1: number, type: BiquadFilterType = 'lowpass', delay = 0) {
  if (!ac || !master || !noiseBuf) return;
  const t = ac.currentTime + delay;
  const s = ac.createBufferSource();
  s.buffer = noiseBuf;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f);
  f.connect(g);
  g.connect(sfxBus || master);
  s.start(t);
  s.stop(t + dur + 0.02);
}

// ------------------------------------------------------------------ generative music
export type MusicMode = 'off' | 'explore' | 'combat' | 'boss';
let musicMode: MusicMode = 'off';
let musicBus: GainNode | null = null;
let droneNodes: { osc: OscillatorNode[]; gain: GainNode } | null = null;
let nextStep = 0;
let stepIdx = 0;
let notePos = 3;
// D minor pentatonic-ish scale (Hz)
const SCALE = [146.83, 174.61, 196.0, 220.0, 261.63, 293.66, 349.23, 440.0];

function ensureMusicBus() {
  if (!ac || !master) return null;
  if (!musicBus) {
    musicBus = ac.createGain();
    musicBus.gain.value = 0.5 * musicVol;
    musicBus.connect(master);
  }
  return musicBus;
}

function startDrone(mode: MusicMode) {
  const bus = ensureMusicBus();
  if (!ac || !bus) return;
  stopDrone(true);
  const g = ac.createGain();
  g.gain.value = 0;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = mode === 'boss' ? 500 : 320;
  const osc = [73.42, 110.0, 146.83].map((fr, i) => {
    const o = ac!.createOscillator();
    o.type = i === 2 ? 'triangle' : 'sawtooth';
    o.frequency.value = fr;
    o.detune.value = (i - 1) * 4;
    o.connect(f);
    o.start();
    return o;
  });
  f.connect(g);
  g.connect(bus);
  g.gain.setTargetAtTime(mode === 'explore' ? 0.045 : 0.06, ac.currentTime, 0.8);
  droneNodes = { osc, gain: g };
}

function stopDrone(instant = false) {
  if (!droneNodes || !ac) return;
  const d = droneNodes;
  droneNodes = null;
  d.gain.gain.setTargetAtTime(0, ac.currentTime, instant ? 0.05 : 0.4);
  const t = ac.currentTime + (instant ? 0.3 : 1.2);
  for (const o of d.osc) { try { o.stop(t); } catch { /* already stopped */ } }
}

export function setMusic(mode: MusicMode) {
  if (!ac || !master) { musicMode = 'off'; return; }
  if (mode === musicMode) return;
  musicMode = mode;
  if (mode === 'off') { stopDrone(); return; }
  startDrone(mode);
  nextStep = ac.currentTime + 0.15;
}

function pluck(freq: number, t: number, vol: number, dur: number) {
  if (!ac || !musicBus) return;
  const o = ac.createOscillator();
  o.type = 'triangle';
  o.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g);
  g.connect(musicBus);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function bassNote(t: number, vol: number) {
  if (!ac || !musicBus) return;
  const o = ac.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(73.42, t);
  o.frequency.exponentialRampToValueAtTime(55, t + 0.22);
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
  o.connect(g);
  g.connect(musicBus);
  o.start(t);
  o.stop(t + 0.3);
}

function scheduleStep(t: number) {
  if (!ac || !musicBus) return;
  const density = musicMode === 'explore' ? 0.32 : musicMode === 'combat' ? 0.58 : 0.85;
  if (Math.random() < density) {
    const jump = [-2, -1, -1, 0, 0, 1, 1, 2][Math.floor(Math.random() * 8)];
    notePos = Math.max(0, Math.min(SCALE.length - 1, notePos + jump));
    const oct = musicMode === 'boss' && Math.random() < 0.25 ? 2 : 1;
    pluck(SCALE[notePos] * oct, t, musicMode === 'explore' ? 0.1 : 0.13, musicMode === 'explore' ? 1.4 : 0.9);
    if (musicMode !== 'explore' && Math.random() < 0.3) pluck(SCALE[notePos] * 1.5, t + 0.02, 0.05, 0.5);
  }
  if (musicMode !== 'explore' && stepIdx % 2 === 0) bassNote(t, musicMode === 'boss' ? 0.22 : 0.16);
  if (musicMode === 'boss' && stepIdx % 2 === 1 && noiseBuf) {
    const s = ac.createBufferSource();
    s.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6000;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    s.connect(f);
    f.connect(g);
    g.connect(musicBus);
    s.start(t);
    s.stop(t + 0.08);
  }
}

export function musicTick() {
  if (!ac || !master || musicMode === 'off') return;
  if (!ensureMusicBus()) return;
  if (nextStep < ac.currentTime) nextStep = ac.currentTime + 0.05;
  const interval = musicMode === 'explore' ? 0.55 : musicMode === 'combat' ? 0.38 : 0.3;
  while (nextStep < ac.currentTime + 0.35) {
    scheduleStep(nextStep);
    nextStep += interval;
    stepIdx++;
  }
}

export function sfx(name: string, vol = 1) {
  if (!ac || muted) return;
  const now = ac.currentTime;
  const minGap = name === 'flame' ? 0.06 : name === 'coin' ? 0.03 : 0.015;
  if (lastPlay[name] && now - lastPlay[name] < minGap) return;
  lastPlay[name] = now;
  const v = vol;
  switch (name) {
    case 'shoot': tone(720, 260, 0.07, 'square', 0.14 * v); break;
    case 'shoot2': tone(520 + Math.random() * 80, 200, 0.05, 'square', 0.1 * v); noise(0.04, 0.05 * v, 3000, 800, 'highpass'); break;
    case 'shoot3': tone(300, 70, 0.14, 'sawtooth', 0.2 * v); noise(0.12, 0.15 * v, 2500, 300); break;
    case 'shotgun': noise(0.2, 0.35 * v, 3500, 300); tone(160, 50, 0.15, 'sawtooth', 0.18 * v); break;
    case 'sniper': noise(0.3, 0.35 * v, 5000, 200); tone(900, 80, 0.25, 'sawtooth', 0.15 * v); break;
    case 'bow': tone(300, 900, 0.05, 'triangle', 0.15 * v); noise(0.08, 0.08 * v, 4000, 1500, 'bandpass'); break;
    case 'magic': tone(500, 1100, 0.15, 'sine', 0.16 * v); tone(750, 1500, 0.12, 'triangle', 0.08 * v); break;
    case 'ice': tone(1400, 600, 0.1, 'triangle', 0.12 * v); break;
    case 'laser': tone(1800, 300, 0.14, 'sawtooth', 0.1 * v); tone(900, 200, 0.14, 'sine', 0.12 * v); break;
    case 'rail': tone(2400, 60, 0.45, 'sawtooth', 0.2 * v); noise(0.4, 0.25 * v, 6000, 200); break;
    case 'zap': noise(0.14, 0.2 * v, 6000, 1000, 'bandpass'); tone(1200, 200, 0.12, 'square', 0.08 * v); break;
    case 'flame': noise(0.1, 0.1 * v, 2500, 900, 'bandpass'); break;
    case 'thump': tone(180, 50, 0.2, 'sawtooth', 0.2 * v); noise(0.15, 0.12 * v, 1500, 200); break;
    case 'void': tone(100, 400, 0.5, 'sine', 0.25 * v); tone(60, 30, 0.6, 'sawtooth', 0.12 * v); break;
    case 'swing': noise(0.13, 0.14 * v, 800, 4000, 'bandpass'); break;
    case 'slam': tone(120, 30, 0.35, 'sawtooth', 0.3 * v); noise(0.3, 0.3 * v, 1200, 100); break;
    case 'hit': tone(240, 110, 0.05, 'square', 0.1 * v); break;
    case 'crit': tone(500, 1200, 0.08, 'square', 0.12 * v); break;
    case 'kill': noise(0.18, 0.18 * v, 2000, 200); tone(300, 80, 0.15, 'square', 0.1 * v); break;
    case 'explode': noise(0.6, 0.5 * v, 2500, 80); tone(90, 28, 0.5, 'sine', 0.35 * v); break;
    case 'coin': tone(988, 988, 0.05, 'square', 0.07 * v); tone(1318, 1318, 0.09, 'square', 0.07 * v, 0.05); break;
    case 'energy': tone(500, 900, 0.1, 'sine', 0.12 * v); break;
    case 'heal': tone(600, 900, 0.1, 'sine', 0.15 * v); tone(900, 1300, 0.14, 'sine', 0.15 * v, 0.09); break;
    case 'pick': tone(400, 800, 0.08, 'triangle', 0.18 * v); tone(800, 1200, 0.1, 'triangle', 0.15 * v, 0.07); break;
    case 'hurt': tone(240, 70, 0.28, 'sawtooth', 0.25 * v); noise(0.2, 0.15 * v, 1500, 200); break;
    case 'armor': tone(900, 500, 0.1, 'square', 0.12 * v); break;
    case 'door': noise(0.4, 0.2 * v, 400, 80); tone(80, 50, 0.35, 'square', 0.12 * v); break;
    case 'chest': [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.14, 'square', 0.1 * v, i * 0.07)); break;
    case 'skill': tone(200, 1200, 0.3, 'sine', 0.22 * v); noise(0.25, 0.15 * v, 800, 5000, 'bandpass'); break;
    case 'dash': noise(0.18, 0.2 * v, 600, 5000, 'bandpass'); break;
    case 'nova': tone(150, 900, 0.4, 'sine', 0.3 * v); noise(0.4, 0.3 * v, 4000, 200); break;
    case 'boss': tone(80, 50, 0.8, 'sawtooth', 0.3 * v); tone(120, 60, 0.8, 'square', 0.15 * v, 0.1); break;
    case 'click': tone(200, 150, 0.04, 'square', 0.08 * v); break;
    case 'swap': tone(500, 700, 0.06, 'triangle', 0.12 * v); break;
    case 'portal': tone(300, 1500, 0.8, 'sine', 0.25 * v); tone(450, 2200, 0.8, 'triangle', 0.12 * v); break;
    case 'spawn': tone(200, 600, 0.2, 'sine', 0.07 * v); break;
    case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.25, 'square', 0.1 * v, i * 0.12)); break;
    case 'die': tone(400, 40, 1.0, 'sawtooth', 0.25 * v); noise(0.8, 0.2 * v, 2000, 60); break;
  }
}
