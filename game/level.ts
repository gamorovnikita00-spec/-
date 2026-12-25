export const GW = 5;
export const GH = 4;
export const CW = 36;
export const CH = 30;

export type RoomType = 'start' | 'combat' | 'treasure' | 'boss' | 'trial';

export interface Door {
  tiles: { x: number; y: number }[];
  closed: boolean;
  open: number; // 0 closed .. 1 open (animation)
  vert: boolean;
}

export interface Room {
  id: number;
  x: number; y: number; w: number; h: number; // interior in tiles
  type: RoomType;
  state: 'idle' | 'active' | 'cleared';
  wave: number;
  waves: number;
  visited: boolean;
  doors: Door[];
  gx: number; gy: number;
  parent: number;
  delay: number;
  emptyT: number;
  trial?: boolean; // испытание: выжить TRIAL_TIME секунд, награда искрами
  trialT?: number;
}

export interface PropSpawn { tx: number; ty: number; kind: 'crate' | 'barrel' | 'pillar' | 'tree' | 'gifts' }

export interface Level {
  mw: number; mh: number;
  tiles: Uint8Array; // 0 void, 1 floor, 2 wall, 3 prop (floor, blocked)
  blk: Uint8Array;
  rooms: Room[];
  doors: Door[];
  props: PropSpawn[];
  torches: { x: number; y: number }[];
  theme: number;
}

const rnd = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));

export function generateLevel(floor: number): Level {
  const mw = GW * CW;
  const mh = GH * CH;
  const tiles = new Uint8Array(mw * mh);
  const want = Math.min(9, 6 + Math.floor((floor - 1) / 2));
  const cells: { gx: number; gy: number; parent: number }[] = [];
  const occ = new Map<string, number>();
  const key = (x: number, y: number) => x + ',' + y;
  cells.push({ gx: rnd(0, GW - 1), gy: rnd(0, GH - 1), parent: -1 });
  occ.set(key(cells[0].gx, cells[0].gy), 0);
  let guard = 0;
  while (cells.length < want && guard++ < 500) {
    const bi = Math.random() < 0.7 ? cells.length - 1 : Math.floor(Math.random() * cells.length);
    const b = cells[bi];
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].sort(() => Math.random() - 0.5);
    for (const [dx, dy] of dirs) {
      const nx = b.gx + dx;
      const ny = b.gy + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH || occ.has(key(nx, ny))) continue;
      cells.push({ gx: nx, gy: ny, parent: bi });
      occ.set(key(nx, ny), cells.length - 1);
      break;
    }
  }
  // depth
  const depth: number[] = [];
  const hasChild = new Array(cells.length).fill(false);
  cells.forEach((c, i) => {
    depth[i] = c.parent < 0 ? 0 : depth[c.parent] + 1;
    if (c.parent >= 0) hasChild[c.parent] = true;
  });
  let boss = 1;
  for (let i = 1; i < cells.length; i++) if (depth[i] >= depth[boss]) boss = i;
  const leaves = cells.map((_, i) => i).filter((i) => i !== 0 && i !== boss && !hasChild[i]);
  const others = cells.map((_, i) => i).filter((i) => i !== 0 && i !== boss);
  const treasure = leaves.length ? leaves[rnd(0, leaves.length - 1)] : others[rnd(0, others.length - 1)];
  // отдельная комната испытания: на половине этажей пристыковываем лист к свободной клетке (не к боссу)
  let trialCell: { gx: number; gy: number; parent: number } | null = null;
  if (Math.random() < 0.5) {
    const opts: { gx: number; gy: number; parent: number }[] = [];
    for (let pi = 0; pi < cells.length; pi++) {
      if (pi === boss) continue;
      const p = cells[pi];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = p.gx + dx; const ny = p.gy + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH || occ.has(key(nx, ny))) continue;
        opts.push({ gx: nx, gy: ny, parent: pi });
      }
    }
    if (opts.length) trialCell = opts[rnd(0, opts.length - 1)];
  }
  if (trialCell) { cells.push(trialCell); occ.set(key(trialCell.gx, trialCell.gy), cells.length - 1); }
  const trial = trialCell ? cells.length - 1 : -1;

  const rooms: Room[] = cells.map((c, i) => {
    const type: RoomType = i === 0 ? 'start' : i === boss ? 'boss' : i === trial ? 'trial' : i === treasure ? 'treasure' : 'combat';
    let w: number, h: number;
    if (type === 'start') { w = 16; h = 12; }
    else if (type === 'boss') { w = 28; h = 18; }
    else if (type === 'treasure') { w = 14; h = 10; }
    else { w = rnd(10, 13) * 2; h = rnd(6, 8) * 2; }
    const ccx = c.gx * CW + CW / 2;
    const ccy = c.gy * CH + CH / 2;
    return {
      id: i, type, x: ccx - w / 2, y: ccy - h / 2, w, h, state: type === 'combat' || type === 'boss' || type === 'trial' ? 'idle' : 'cleared',
      wave: 0, waves: type === 'boss' ? 1 : type === 'trial' ? 999 : 2 + (floor >= 3 ? 1 : 0), visited: false, doors: [], gx: c.gx, gy: c.gy, parent: c.parent, delay: 0, emptyT: 0,
      trial: type === 'trial', trialT: 0,
    };
  });

  for (const r of rooms) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) tiles[y * mw + x] = 1;
  }
  const doors: Door[] = [];
  const carve = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles[y * mw + x] = 1;
  };
  const mkDoor = (room: Room, x: number, y: number, vert: boolean) => {
    const d: Door = { tiles: [], closed: false, open: 1, vert };
    for (let i = -1; i <= 1; i++) d.tiles.push(vert ? { x: x + i, y } : { x, y: y + i });
    room.doors.push(d);
    doors.push(d);
  };
  for (let i = 1; i < rooms.length; i++) {
    const b = rooms[i];
    const a = rooms[b.parent];
    const ay = a.y + a.h / 2;
    const ax = a.x + a.w / 2;
    if (a.gy === b.gy) {
      const left = a.gx < b.gx ? a : b;
      const right = a.gx < b.gx ? b : a;
      const cy = left.y + left.h / 2;
      carve(left.x + left.w, cy - 1, right.x - 1, cy + 1);
      mkDoor(left, left.x + left.w, cy, false);
      mkDoor(right, right.x - 1, cy, false);
    } else {
      const top = a.gy < b.gy ? a : b;
      const bot = a.gy < b.gy ? b : a;
      const cx = top.x + top.w / 2;
      carve(cx - 1, top.y + top.h, cx + 1, bot.y - 1);
      mkDoor(top, cx, top.y + top.h, true);
      mkDoor(bot, cx, bot.y - 1, true);
    }
    void ay; void ax;
  }
  // walls
  const src = tiles.slice();
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      if (src[y * mw + x] !== 0) continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= mw || ny >= mh) continue;
          if (src[ny * mw + nx] === 1) { near = true; break; }
        }
      }
      if (near) tiles[y * mw + x] = 2;
    }
  }

  // props
  const props: PropSpawn[] = [];
  const propAt = new Set<string>();
  const farFromDoors = (r: Room, x: number, y: number) =>
    r.doors.every((d) => d.tiles.every((t) => Math.abs(t.x - x) + Math.abs(t.y - y) > 4));
  const tryProp = (r: Room, kind: PropSpawn['kind'], x: number, y: number) => {
    if (x < r.x + 2 || y < r.y + 2 || x >= r.x + r.w - 2 || y >= r.y + r.h - 2) return;
    if (!farFromDoors(r, x, y)) return;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (propAt.has(key(x + dx, y + dy))) return;
    propAt.add(key(x, y));
    props.push({ tx: x, ty: y, kind });
    tiles[y * mw + x] = 3;
  };
  for (const r of rooms) {
    if (r.type === 'combat' || r.type === 'trial') {
      const n = rnd(4, 9);
      for (let i = 0; i < n * 3 && props.length < 400; i++) {
        const k = Math.random();
        // новогодние пропы: подарки ломаются как ящики, ёлка — как колонна
        tryProp(r, k < 0.45 ? 'crate' : k < 0.6 ? 'barrel' : k < 0.78 ? 'pillar' : k < 0.92 ? 'gifts' : 'tree', rnd(r.x + 2, r.x + r.w - 3), rnd(r.y + 2, r.y + r.h - 3));
      }
    } else if (r.type === 'boss') {
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      for (const [dx, dy] of [[-8, -4], [7, -4], [-8, 3], [7, 3]]) tryProp(r, 'pillar', cx + dx, cy + dy);
      tryProp(r, 'crate', cx - 11, cy);
      tryProp(r, 'crate', cx + 10, cy - 1);
    } else if (r.type === 'treasure') {
      tryProp(r, 'crate', r.x + 2, r.y + 2);
      tryProp(r, 'crate', r.x + r.w - 3, r.y + 2);
      tryProp(r, 'barrel', r.x + 2, r.y + r.h - 3);
      tryProp(r, 'barrel', r.x + r.w - 3, r.y + r.h - 3);
    }
  }

  const blk = new Uint8Array(mw * mh);
  for (let i = 0; i < blk.length; i++) blk[i] = tiles[i] === 1 ? 0 : 1;

  const torches: { x: number; y: number }[] = [];
  for (const r of rooms) {
    for (let x = r.x + 3; x < r.x + r.w - 2; x += 7) {
      if (tiles[(r.y - 1) * mw + x] === 2) torches.push({ x, y: r.y - 1 });
    }
  }
  return { mw, mh, tiles, blk, rooms, doors, props, torches, theme: (floor - 1) % 3 };
}
