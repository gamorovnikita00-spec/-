// Pure pixel-art data. Rows with half the sprite width are mirrored automatically.
export type Pal = Record<string, string>;
export interface SpriteSrc {
  w: number;
  frames: string[][];
  pal: Pal;
  outline?: string | null;
  mirror?: boolean;
  shade?: boolean; // объёмная подсветка краёв (по умолчанию включена)
}

export const OUTLINE = '#10101a';

// ---------- humanoid helper (top 12 rows + 4 rows of legs) ----------
// Кадры: 0 — покой, 1 — шаг левой вперёд, 2 — шаг правой вперёд, 3 — пронос (ноги вместе, корпус выше).
// Цикл ходьбы 1 → 3 → 2 → 3 даёт нормальную походку, а не «топ-топ на месте».
const LEG_IDLE = ['....qpp.', '....qpp.', '....fff.', '...ffff.'];
const LEG_W1 = ['....qpp..ppq....', '....qpp...ff....', '....fff.........', '...ffff.........'];
const LEG_W2 = ['....qpp..ppq....', '....ff...ppq....', '.........fff....', '.........ffff...'];
const LEG_PASS = ['....qpp..ppq....', '....qpp..ppq....', '.....ff..ff.....', '................'];

function humanoid(top: string[], pal: Pal): SpriteSrc {
  return {
    w: 16,
    frames: [top.concat(LEG_IDLE), top.concat(LEG_W1), top.concat(LEG_W2), top.concat(LEG_PASS)],
    pal,
  };
}

// ---------- HEROES ----------
// Ноги героев: полноширинные кадры (16 символов), 6 строк, светлый край, средний тон и тёмный сапог.
// Цвета ног задаются на каждого героя ключами 1 (свет), 2 (средний), 3 (сапог) — не пересекаются с остальной палитрой.
type LegSet = { 1: string; 2: string; 3: string };
const LEGS: Record<string, LegSet> = {
  rogue: { 1: '#3a4160', 2: '#262b3d', 3: '#101218' },
  engineer: { 1: '#7f8aa0', 2: '#566074', 3: '#262b3a' },
  paladin: { 1: '#8fa0c8', 2: '#48526e', 3: '#1d2233' },
  hunter: { 1: '#3c8657', 2: '#285a3b', 3: '#14161c' },
  berserker: { 1: '#5a5a6a', 2: '#3a3a48', 3: '#14161c' },
  raven: { 1: '#2c3f66', 2: '#1e2b48', 3: '#0d1020' },
  thunder: { 1: '#2f7fd6', 2: '#24508a', 3: '#101a30' },
  aurel: { 1: '#c99a2e', 2: '#8a6a20', 3: '#1d1608' },
};
const LEG_IDLE8 = ['....12..', '....12..', '....22..', '....22..', '...333..', '...333..'];
const LEG_LIFT8 = ['....12..', '....12..', '....22..', '...333..', '........', '........'];
const LEG_PASS8 = ['......21', '......22', '......22', '......22', '.....333', '.....333'];
const legRow = (l8: string, r8: string) => l8 + r8.split('').reverse().join('');
function heroHumanoid(top: string[], pal: Pal, legs: LegSet): SpriteSrc {
  const idle = LEG_IDLE8.map((r) => legRow(r, r));
  const step1 = LEG_IDLE8.map((r, i) => legRow(r, LEG_LIFT8[i]));
  const step2 = LEG_IDLE8.map((r, i) => legRow(LEG_LIFT8[i], r));
  const pass = LEG_PASS8.map((r) => legRow(r, r));
  return {
    w: 16,
    frames: [top.concat(idle), top.concat(step1), top.concat(step2), top.concat(pass)],
    pal: { ...pal, ...legs },
  };
}

// Рыцарь: длинные видимые ноги (6 строк) со светлыми наколенниками и тёмными сапогами.
// Кадры ходьбы: 0 — покой, 1 — левая нога вперёд, 2 — правая нога вперёд, 3 — ноги вместе.
// Ноги в полной ширине (16 символов), поэтому зеркалирование не портит асимметрию шага.
// Верх рыцаря нарисован вручную полной шириной (16 пикселей): свет слева сверху, поэтому
// левая сторона светлее, правая темнее. Оттенки: A/a — блик и свет, b/B — основной, c/d — тень.
const KNIGHT_TOP: string[] = [
  '......RRrr......',
  '.....RRRRrrr....',
  '...AAAaabbbcc...',
  '...AaaaabbbccD..',
  '...akkkkkkkkcd..',
  '...bkkwkkkkkcdd.',
  '...bbbbbbbbccdd.',
  '..bBBaaabbbcdd..',
  '.ccBbGggggGbcdd.',
  '.scbbbbbbbbbcSs.',
  '.sSbbbbbbbbbcSs.',
  '..cccggggGcccd..',
];
const knight: SpriteSrc = {
  w: 16,
  frames: [
    KNIGHT_TOP.concat([
      '....hb....bh....',
      '....hb....bh....',
      '....hc....ch....',
      '....hc....ch....',
      '...kkk....kkk...',
      '...kkk....kkk...',
    ]),
    KNIGHT_TOP.concat([
      '....hb....bh....',
      '....hb....bh....',
      '....hc....ch....',
      '....hc....kkk...',
      '...kkk..........',
      '...kkk..........',
    ]),
    KNIGHT_TOP.concat([
      '....hb....bh....',
      '....hb....bh....',
      '....hc....ch....',
      '...kkk....ch....',
      '..........kkk...',
      '..........kkk...',
    ]),
    KNIGHT_TOP.concat([
      '......hbbh......',
      '......hcch......',
      '......hcch......',
      '......hcch......',
      '.....kkkkkk.....',
      '.....kkkkkk.....',
    ]),
  ],
  pal: { R: '#f0584f', r: '#a4302b', A: '#f7faff', a: '#d5deef', b: '#97a6c6', B: '#b9c6e0', c: '#6a7898', d: '#434d69', k: '#1d2233', w: '#ffffff', g: '#ffd23f', G: '#b8862a', s: '#f1c398', S: '#c48a5c', h: '#c4d2ea', p: '#48526e', q: '#363e55', f: '#262b3d' },
};

const rogue = heroHumanoid(
  [
    '.....ggg', '....gGGG', '...gGGGH', '...gGkkk', '...gksss', '...gkess',
    '...grrrr', '..gGrRrr', '.gGGgrRr', '.sgGGgdd', '.sgGGgGG', '..gGGGGG',
  ],
  { g: '#285a3b', G: '#3c8657', H: '#6cc084', s: '#f0c08c', k: '#17241c', e: '#ffe14a', r: '#d04a3f', R: '#8a2a2a', d: '#7a5530', p: '#2d3140', q: '#202330', f: '#14161c' },
  LEGS.rogue,
);

const engineer = heroHumanoid(
  [
    '......oo', '.....ooo', '....oooo', '..OOOOOO', '...mmmmm', '...mdcdd',
    '...mmmmm', '..MMMmmm', '.mMoooyy', '.mMooyyy', '.dM.oooo', '....MMMM',
  ],
  { o: '#ff9a2e', O: '#c96a14', m: '#b3bdd0', M: '#6f7a90', d: '#262b3a', c: '#52f0ff', y: '#ffd93d', p: '#7f8aa0', q: '#566074', f: '#2b3040' },
  LEGS.engineer,
);

const wizardTop = [
  '.......d', '......dp', '.....dpp', '....dppP', '...dpppy', '.ddddddd', '....dsss', '....sess',
  '...dWWWW', '..ppWWWV', '.ppPpWWV', '.spPppyy', '..ppPppp', '..pppPpp',
];
const wizard: SpriteSrc = {
  w: 16,
  frames: [
    wizardTop.concat(['.dpppppp', '.dddddpp']),
    wizardTop.concat(['..dppppp', '..ddpppp']),
    wizardTop.concat(['.dpppppp', '.dddddpp']),
  ],
  pal: { d: '#3a2270', p: '#6a3fb5', P: '#9a78e8', y: '#ffc83d', W: '#ececf4', V: '#b4b4c8', s: '#f1c398', e: '#1a1a2a' },
};

// ---------- ENEMIES ----------
const goblin = humanoid(
  [
    '......GG', '.....Ggg', '..g.Gggg', '.ggggggg', '..gggegg', '...GgGxG',
    '....GGGG', '...wwwww', '..gwwWww', '..gwwWww', '..g.bbbb', '....wwww',
  ],
  { g: '#74c452', G: '#41902f', e: '#ffe14a', x: '#f5f5e0', w: '#8a5a2b', W: '#5c3a1c', b: '#3a2410', p: '#5c3a1c', q: '#44290f', f: '#2b1a0a' },
);

const archer = humanoid(
  [
    '.....hhh', '....hhhH', '...hhHHH', '...hHGGG', '...hGegg', '...hGgxg',
    '...hhGGG', '..hhhhhh', '.ghhHhhh', '.ghhHhbb', '..g.hhhh', '....hhhh',
  ],
  { h: '#a47c4a', H: '#6e5230', g: '#74c452', G: '#41902f', e: '#ffe14a', x: '#f5f5e0', b: '#3a2a18', p: '#5a4428', q: '#3f2e1a', f: '#2a1d10' },
);

const skeleton = humanoid(
  [
    '......ww', '.....www', '....wwww', '....wkrw', '....wwWW', '....wkwk',
    '.......W', '..wwwWwk', '.w.wkWwk', '.w.wWkWk', '.w..wkwk', '....wwWW',
  ],
  { w: '#f0ebdc', W: '#b9b29c', k: '#1b1b24', r: '#ff4a4a', p: '#e0dac6', q: '#b9b29c', f: '#cfc9b4' },
);

const mageTop = [
  '.....ddd', '....dRRR', '...dRRrr', '...dRkkk', '...dkekk', '...drkkk', '..dRrrrr', '.dRRrrdd',
  '.drrrrRd', '.drrrdRR', '.drrrree', '..drrrrr', '..drrrrr', '..drrrdd',
];
const mage: SpriteSrc = {
  w: 16,
  frames: [
    mageTop.concat(['.dRrrrrr', '.dddrrrr']),
    mageTop.concat(['..dRrrrr', '..ddrrrr']),
    mageTop.concat(['.dRrrrrr', '.dddrrrr']),
  ],
  pal: { d: '#3d0f1f', R: '#d24a68', r: '#8a1f3d', k: '#150810', e: '#ffd23f' },
};

const slime: SpriteSrc = {
  w: 16,
  frames: [[
    '........', '........', '........', '........', '........', '....gggg', '..ggllgg', '.gglgggg',
    '.ggggggg', '.gggwwgg', '.gggwegg', '.ggGGGGG', 'gggggggg', 'gggggggg', 'Gggggggg', 'GGGGGGGG',
  ]],
  pal: { g: '#5fd36b', G: '#2f8f48', l: '#bdf9bf', w: '#ffffff', e: '#16251a' },
};

const batA = [
  '........', '........', 'p.....d.', 'pp....dp', 'ppp..ddp', 'pPppdppp', 'pPPppepp', '.pPppppp',
  '...pppfp', '....pppp', '.....ppd', '......dd', '........', '........', '........', '........',
];
const batB = [
  '........', '........', '........', '......dp', '.....dpp', '...pdppp', '..ppPepp', '.pppppPp',
  'pPppppfp', 'pp..pppp', 'p....ppd', '......dd', '........', '........', '........', '........',
];
const bat: SpriteSrc = { w: 16, frames: [batA, batB], pal: { p: '#8a45b8', P: '#b57be0', d: '#45215c', e: '#ff4a4a', f: '#ffffff' } };

const boar: SpriteSrc = {
  w: 16,
  frames: [[
    '........', '........', '..BB....', '.BbbBbbb', '.bbbbbbb', '.bbbebbb', '.bbbbbbb', '..bbnnnn',
    '..tbnknn', '..tbnnnn', '..bbBBBB', '.bbbbbbb', 'bbBbbbbb', 'bbbbbbbb', '.dd..dd.', '.dd..dd.',
  ]],
  pal: { b: '#9a6440', B: '#654028', t: '#f4eed8', e: '#ffdd33', n: '#e8a0a0', k: '#3a1a1a', d: '#2a1a10' },
};

const bomber: SpriteSrc = {
  w: 16,
  frames: [[
    '.......ss.......', '.......f', '.......f', '....kkkk', '..kkKKKK', '.kkKhhKK', '.kKhkkkk', '.kkkekkk',
    '.kkkkkkk', '.kkkxkxk', '.kkkkkkk', '..kkkkkk', '...kkkkk', '....kkkk', '...oo...', '...oo...',
  ]],
  pal: { k: '#2d3043', K: '#4b5070', h: '#8a91b8', e: '#ff5a3a', x: '#f4f4e8', f: '#c9a15a', s: '#ffd23f', o: '#d98a2a' },
};

const turret: SpriteSrc = {
  w: 16,
  frames: [[
    '........', '........', '........', '........', '........', '....mmmm', '..mmllmm', '.mmlmmMM',
    '.mmmMeee', '.mmmMMee', '.mmmmMMM', '.MMMMMMM', 'MMddMMMM', 'MddddddM', 'dddddddd', 'dddddddd',
  ]],
  pal: { m: '#8791ad', M: '#59627e', l: '#c2cbe0', d: '#272c40', e: '#ff4a4a' },
};

const ogre: SpriteSrc = {
  w: 20,
  frames: [
    [
      '..........', '....GGGGGG', '...Ggggggg', '..Gggggggg', '..gggeGggg', '..ggGGgggg', '..gxgGGGGG', '....ggGggg',
      '..ccccGggg', '.gcccccccc', 'gGccGcccbb', 'gGcccGcccc', 'ggcccccccb', '.gccbbbbbb', '..cccccbbb', '..cccccccc',
      '..ddddd..g', '..ddddd...', '.dddddd...', '.dddddd...',
    ],
  ],
  pal: { g: '#8fa05c', G: '#5c6a38', e: '#ffdd33', x: '#f4eed8', c: '#8a5a2b', b: '#d8a64a', d: '#3a2410' },
};

// ---------- BOSSES (24 wide) ----------
const slimeKing: SpriteSrc = {
  w: 24,
  frames: [[
    '............', '............', '...y...y...y', '...yy..yy.yy', '...yYyyYyyYy', '...yyyyyyyyy',
    '.....gggggll', '...ggglllggg', '..gglllggggg', '.ggllggggggg', '.ggggggggggg', 'gggggggggggg',
    'ggggwwwwgggg', 'ggggwweegggg', 'gggggggggggg', 'gggggGGGGGGG', 'ggggggGxGxGx', 'ggggggGGGGGG',
    'gggggggggggg', 'gggggggggggg', 'Gggggggggggg', 'GGGGGGGGGGGG', '............', '............',
  ]],
  pal: { g: '#5fd36b', G: '#2f8f48', l: '#bdf9bf', w: '#ffffff', e: '#16251a', y: '#ffc83d', Y: '#e0462f', x: '#f4f4e8' },
};

const lich: SpriteSrc = {
  w: 24,
  frames: [
    [
      '....y...y..y', '....yy..yyyy', '....yYyyYyYy', '....yyyyyyyy', '....ddddwwww', '...dddwwwwww',
      '..dddwwwwwww', '..dddwkkkwww', '..dddwkkrwww', '..dddwwwwwkk', '..dddwwkwkwk', '...ddwwwwwww',
      '.dpppppdddpp', 'dpPpppppdppp', 'wpPppppppppp', '.dpPpppppppp', '.dpppPpppppp', '..dpppPppppp',
      '..dppppppppp', '...dpppppppp', '...dpppdpppp', '....dpp.dppp', '.....d...dpp', '............',
    ],
    [
      '....y...y..y', '....yy..yyyy', '....yYyyYyYy', '....yyyyyyyy', '....ddddwwww', '...dddwwwwww',
      '..dddwwwwwww', '..dddwkkkwww', '..dddwkkrwww', '..dddwwwwwkk', '..dddwwkwkwk', '...ddwwwwwww',
      '.dpppppdddpp', 'dpPpppppdppp', 'wpPppppppppp', '.dpPpppppppp', '.dpppPpppppp', '..dpppPppppp',
      '..dppppppppp', '...dpppppppp', '....dpdppppp', '.....dp.dppp', '......d..dpp', '............',
    ],
  ],
  pal: { y: '#ffc83d', Y: '#e0462f', d: '#241448', p: '#5a36a0', P: '#8a66d8', w: '#ece8d8', k: '#12091f', r: '#5cf2ff' },
};

// ---------- PROPS ----------
const crate: SpriteSrc = {
  w: 16,
  frames: [[
    'WWWWWWWW', 'WwwwwwwW', 'WwWwwwww', 'WwwWwwww', 'WwwwWwww', 'WwwwwWww', 'WwwwwwWw', 'WwwwwwwW',
    'WwwwwwWw', 'WwwwwWww', 'WwwwWwww', 'WwwWwwww', 'WwWwwwww', 'WwwwwwwW', 'WWWWWWWW',
  ]],
  pal: { W: '#5c3a1c', w: '#b07a3e' },
  outline: null,
};

const barrel: SpriteSrc = {
  w: 16,
  frames: [[
    '..kkkkkk', '.krrrrrr', '.krRrrrr', '.kkkkkkk', '.kyykyyk', '.kykyky.', '.kkkkkkk', '.krrrrrr',
    '.krRrrrr', '.krrrrrr', '.kkkkkkk', '.krrrrrr', '..kkkkkk',
  ]],
  pal: { k: '#2a1414', r: '#c93a30', R: '#f06a50', y: '#ffd23f' },
  outline: null,
};

const pillar: SpriteSrc = {
  w: 16,
  frames: [[
    'kkkkkkkk', 'kLLLLLLL', 'kLssssss', 'kkkkkkkk', '.kssLsss', '.kssLsSS', '.kssLsSS', '.kssLsSS',
    '.kssLsSS', '.kssLsSS', '.kssLsSS', '.kssLsSS', '.kssLsSS', '.kssLsSS', 'kkkkkkkk', 'kLLLLLLL',
    'kLssssss', 'kssssSSS', 'kkkkkkkk',
  ]],
  pal: { k: '#1d2030', L: '#a2a8c8', s: '#767da0', S: '#555c80' },
  outline: null,
};

function chest(main: string, dark: string, trim: string): SpriteSrc {
  return {
    w: 16,
    frames: [
      [
        '..kkkkkk', '.kwwwwww', 'kwwWwwww', 'kwwwwwww', 'kkkkkkkk', 'kwwwwyyy', 'kwwwwyyl', 'kwwwwwww',
        'kwwwwwww', 'kkkkkkkk',
      ],
      [
        '..kkkkkk', '.kwwwwww', 'kwwWwwww', 'kkkkkkkk', 'kddddddd', 'kdyyyyyy', 'kwwwwwww', 'kwwwwwww',
        'kwwwwwww', 'kkkkkkkk',
      ],
    ],
    pal: { k: '#1a0f08', w: main, W: dark, y: trim, l: '#ffffff', d: '#2a1608' },
    outline: null,
  };
}

const heart: SpriteSrc = {
  w: 8,
  frames: [['.rr.', 'rhrr', 'rrrr', '.rrr', '..rr', '...r']],
  pal: { r: '#ff4a5a', h: '#ffc4cc' },
};

// ---------- WEAPONS (not mirrored) ----------
const WP: Pal = {
  k: '#1d1f2b', d: '#3a3f55', m: '#6d7690', l: '#aab4cc', h: '#eef3ff', w: '#8a5a2b', W: '#5c3a1c',
  r: '#e0463f', R: '#8f2424', y: '#ffc83d', Y: '#b8892a', g: '#4cc36b', G: '#3b7a3f', b: '#4aa8ff',
  B: '#2468b8', c: '#5ef2ff', p: '#b66cff', P: '#6a3fb5', o: '#ff9a3c', e: '#ffffff', O: '#c96a14',
};

const wsrc = (rows: string[]): SpriteSrc => ({ w: 0, frames: [rows], pal: WP, mirror: false });

export const WEAPON_SPRITES: Record<string, SpriteSrc> = {
  pistol: wsrc(['..llllll.', '..mmmmmmm', '..dddddd.', '..ww.....', '..ww.....']),
  revolver: wsrc(['..llllllll.', '..mmmmmmmmm', '..ddyydddd.', '..wwdd.....', '..www......', '..ww.......']),
  smg: wsrc(['..llllllllll.', '..mmmmmmmmmmm', '..ddmmddddd..', '..wwd.dd.....', '..ww..dd.....', '.......dd....']),
  rifle: wsrc([
    'wwww.llllllllllllll', 'wwwwmmmmmmmmmmmmmmm', '.wwwddddmmddddddd..', '....wwd.dd.........',
    '....ww..dd.........', '.........d.........',
  ]),
  shotgun: wsrc(['wwwwlllllllllllllll', 'wwwwmmmmmmmmmmmmmmm', '.wwwddddWWWWdddddd.', '..wwd..............', '..ww...............']),
  boomstick: wsrc([
    'wwwllllllllllllll', 'wwwmmmmmmmmmmmmmm', 'wwwddddddddddddd.', 'wwwllllllllllllll', '.wwmmmmmmmmmmmmmm',
    '..ww.............', '..w..............',
  ]),
  sniper: wsrc([
    '.......ddddd...........', 'wwwww..dcccd...........', 'wwwwwdddddddddddddddd..', 'wwwwwlllllllllllllllllll',
    'wwwwwmmmmmmmmmmmmmmmmmmm', '.wwwwddddddddddddddddddd', '...wwd..d...............', '...ww...................',
  ]),
  minigun: wsrc([
    '...ddddddddddddddd.', '..ddmmmmmmmmmmmmmml', '.yyddllllllllllllll', 'yyyddmmmmmmmmmmmmml',
    '.yyddllllllllllllll', '..ddmmmmmmmmmmmmmml', '...wwdddddddddddd..', '...ww..............',
  ]),
  rocket: wsrc([
    '....................rr', '..GGGGGGGGGGGGGGGGrrRr', '.GgggggggggggggggggRRr', '.GGGGGGGGGGGGGGGGGrrRr',
    '..ddww..d.............', '...ww.................',
  ]),
  grenade: wsrc(['..lllllllll.', '.dmmmmmmmmmm', '.ddyyyyydddd', '.dmmmmmmmmmd', '..wwdd......', '..ww........']),
  laser: wsrc([
    '........lllllllllll.', '..lllllhhhhhhhhhhhhc', '.llmmmmmcccccccccmmc', '..dddddddddmmmmmmmm.',
    '...wwd.dd...........', '...ww...............',
  ]),
  railgun: wsrc([
    '...pp.pp.pp.pp.pp.pp..', '..llllllllllllllllllll', '.dmmmcccccccccccccmmml', '..llllllllllllllllllll',
    '..dddd..ww.ddd........', '......wwd.............',
  ]),
  flame: wsrc([
    '..RRRR..........', '.RrrrRdddddddmoo', '.RrrrRmmmmmmmmoy', '.RRRRRddddddddoo', '..wwd.dd........',
    '..ww............',
  ]),
  frost: wsrc([
    '...llllllbbc..', '..mmmmmmmbcce.', '..ddddddbbcc..', '..wwd.dddb....', '..ww..........',
  ]),
  tesla: wsrc([
    '..........yy..', '.........yceey', '..dddddddmyceey', '.dmmmmmmmmyceey', '..dddddddmyyyy.', '..wwd...........',
    '..ww............',
  ]),
  ricochet: wsrc(['..llllllll.', '..mmmmmmmmg', '..ddddddggg', '..wwd.dgg..', '..ww.......']),
  void: wsrc([
    '..........ppp...', '..dddddd.pPPPp..', '.dmmmmmmpPkkPp..', '..dddddd.pPPPp..', '..wwd.....ppp...', '..ww............',
  ]),
  bow: wsrc([
    'eww...', 'e.ww..', 'e..ww.', 'e...w.', 'e...ww', 'e....w', 'e....w', 'e....w', 'e....w', 'e...ww',
    'e...w.', 'e..ww.', 'e.ww..', 'eww...',
  ]),
  crossbow: wsrc([
    '.......ww...', '.......w.w..', '.......w..w.', 'wwwwddddlmmmm', '.......w..w.', '.......w.w..', '.......ww...',
    '..ww.........',
  ]),
  staff: wsrc([
    '.................pp.', '................pcep', 'wwwwwwwwwwwwwwwpcep', '................pcep', '.................pp.',
  ]),
  firestaff: wsrc([
    '.................oo.', '................oyyo', 'wwwwwwwwwwwwwwwoyyo', '................oyyo', '.................oo.',
  ]),
  sword: wsrc([
    '....y................', 'ww..yy.lllllllllllll.', 'wwwyyyhhhhhhhhhhhhhhhl', 'ww..yy.lllllllllllll.', '....y................',
  ]),
  dagger: wsrc(['..y.............', 'wwyyhhhhhhhhhl..', '..y.............']),
  katana: wsrc([
    'ddddyyhhhhhhhhhhhhhhhhhhhh', 'ddddyyllllllllllllllllllll', '.....y.....................',
  ]),
  spear: wsrc([
    '.................ll.....', 'wwwwwwwwwwwwwwwwlhhll...', 'WWWWWWWWWWWWWWWWlhhhhhhl', 'wwwwwwwwwwwwwwwwlhhll...',
    '.................ll.....',
  ]),
  axe: wsrc([
    '..............llll.', '.............lhhhhl', 'wwwwwwwwwwwwwlhhhll', 'WWWWWWWWWWWWWlhhhll', '.............lhhhhl',
    '..............llll.',
  ]),
  scythe: wsrc([
    '....................lllll.', 'wwwwwwwwwwwwwwwwwwllhhhhhl', 'WWWWWWWWWWWWWWWWWWlhhhhhhl', 'wwwwwwwwwwwwwwwwwwllhhhhhl',
    '....................lllll.',
  ]),
  hammer: wsrc([
    '..................mmmm', 'wwwwwwwwwwwwwwwmllllm', 'WWWWWWWWWWWWWWWmllllm', 'wwwwwwwwwwwwwwwmllllm',
    '..................mmmm',
  ]),
  wrench: wsrc([
    '..............mm.mm', 'wwwwwwwwwwwwmmmmmmm', 'WWWWWWWWWWWWmmmmmmm', '..............mm.mm',
  ]),
  flamesword: wsrc([
    '....y...............oo', 'ww..yy.rrrrrrrrrrroooo', 'wwwyyyoooooooyyyyyyyyo', 'ww..yy.rrrrrrrrrrroooo',
    '....y...............oo',
  ]),
  boomerang: wsrc([
    '.......ww', '......www', '.....wwW.', '....wwW..', '...wwW...', '....wwW..', '.....wwW.', '......www', '.......ww',
  ]),
  club: wsrc(['wwwwwwwwWWW', 'wwwwwwwwWWWW', 'WWWWWWWWWWW']),
  bone: wsrc(['e..........e', 'eeeeeeeeeeee', 'e..........e']),
  // ---- новые оружия ----
  shuriken: wsrc([
    '....l....', '...lhl...', '..lhhhl..', 'lllhhhlll', '..lhhhl..', '...lhl...', '....l....',
  ]),
  flail: wsrc([
    'wwwwwwWWW.......', 'wwwwwwWW..l.....', '.........l.l....', '..........l.....', '..........mmm...', '.........mkkkm..', '..........mmm...',
  ]),
  harpoon: wsrc([
    '...........ll.', 'wwwwwwwwwwwwlhhhl', 'WWWWWWWWWWWWlhhhhhl', 'wwwwwwwwwwwwlhhhl', '...........ll.',
  ]),
  icesword: wsrc([
    'ddddyyeeeeeeeeeeeeeeeeeeee', 'ddddyyccccccccccccccccccccc', '.....y......................',
  ]),
};
// bone uses a different palette (bone colour)
WEAPON_SPRITES.bone.pal = { ...WP, e: '#f0ebdc' };
// рецветы старых спрайтов: огненный лук и лавовый молот
WEAPON_SPRITES.firebow = { ...WEAPON_SPRITES.bow, pal: { ...WP, w: '#ff7a2a', W: '#a83a10', e: '#ffe08a' } };
WEAPON_SPRITES.lavahammer = { ...WEAPON_SPRITES.hammer, pal: { ...WP, m: '#8a2a0c', l: '#ff8a2a', w: '#4a3026', W: '#2a1a12' } };



// ---------- новые бойцы (магазин) ----------
const paladin = heroHumanoid(
  [
    '.....hhh', '....hhhh', '...hhhhh', '...hkkkk', '...hsksk', '...hssss',
    '...wwwww', '..wwgwww', '.bbwgwwbb', '.bbbbbbbb', '.bbbbbbbb', '..bbbbbb',
  ],
  { h: '#ffd23f', k: '#1d2233', s: '#f1c398', w: '#f4f7ff', g: '#ffc83d', b: '#4a6fd6', p: '#48526e', q: '#363e55', f: '#262b3d' },
  LEGS.paladin,
);
const hunter = heroHumanoid(
  [
    '.....rF.', '....tttt', '..TTTTTT', '...tsss.', '...tsks.', '...tsss.',
    '...llll.', '..lLLLl.', '.lLLLLLl', '.dLLLLLd', '.dLLLLLd', '..dddddd',
  ],
  { r: '#e0463f', F: '#ffffff', t: '#7a4a22', T: '#4d2e14', s: '#f0c08c', k: '#1d1a14', l: '#3c8657', L: '#285a3b', d: '#7a5530', p: '#2d3140', q: '#202330', f: '#14161c' },
  LEGS.hunter,
);
const berserker = heroHumanoid(
  [
    'h......h', 'hR....Rh', '.RRRRRR.', '.RkkkkR.', '..sesse.', '..snnns.',
    '..aaaaa.', '.aaAaAaa', '.aaaaaaa', '.AaaaaaA', '..AAAAA.', '...AAA..',
  ],
  { h: '#f0ebdc', R: '#8f2424', k: '#1a0c0c', s: '#e0a070', e: '#ff4a4a', n: '#8a8a9a', a: '#6d1f1f', A: '#3a1010', p: '#2d3140', q: '#202330', f: '#14161c' },
  LEGS.berserker,
);

// ---------- NPC лобби ----------
const elder = humanoid(
  [
    '..wwww..', '.wwwwwww', '.wsksksw', '.wsssssw', '..wwwww.', '..WWWWW.',
    '.pppppp.', 'pPpgpppp', 'pppppppp', 'PPpppppP', 'PPPPPPPP', '.PPPPPP.',
  ],
  { w: '#e8e8f0', W: '#b0b0c0', s: '#f1c398', k: '#1d2233', p: '#7a4fb0', P: '#4b2e7a', g: '#ffc83d', q: '#363e55', f: '#262b3d' },
);
const merchant = humanoid(
  [
    '..yyyy..', '.yyyyyyy', '.ysksksy', '.yssssy.', '..hhhh..', '..GGGG..',
    '.GgggggG', '.GgaaaaG', '.Ggaaagg', '.gggggggg', '.ggggggg.', '..gggggg',
  ],
  { y: '#ffd23f', h: '#8a5a2b', s: '#f1c398', k: '#1d2233', g: '#3c8657', G: '#285a3b', a: '#ffffff', p: '#2d3140', q: '#202330', f: '#14161c' },
);
const smith = humanoid(
  [
    '..dddd..', '.dddddd.', '.dsksds.', '.dssssd.', '..bbbb..', '..BBBB..',
    '.BBBBBBB', '.bBBBBBb', '.BBbBBbb', '.BBBBBBB', '.BBBBBBB', '..BBBBBB',
  ],
  { d: '#3a2a22', s: '#e0a070', k: '#1d1a14', b: '#8a5a2b', B: '#5c3a1c', p: '#2d3140', q: '#202330', f: '#14161c' },
);
export const NPC_SPRITES: Record<string, SpriteSrc> = { elder, merchant, smith };

// ---------- компаньоны (маленькие спутники героя) ----------
export const COMPANION_SPRITES: Record<string, SpriteSrc> = {
  wisp: { w: 7, frames: [['..yyy..', '.yWWWy.', 'yWWWWWy', '.yWWWy.', '..yyy..']], pal: { y: '#ffd23f', Y: '#ff9a2e', W: '#fff7c2', k: '#10101a' } },
  golem: { w: 7, frames: [['.ggggg.', 'gGGGGGg', 'gGkGkGg', 'gGGGGGg', 'gGGGGGg', '.g...g.']], pal: { g: '#7a7a8e', G: '#b0b0c0', k: '#1d2233' } },
  owl: { w: 7, frames: [['.oo.oo.', 'oYkoYko', 'oYYoYYo', 'ooooooo', '.ooooo.', '..o.o..']], pal: { o: '#a0643a', Y: '#ffe14a', k: '#1d1a14' } },
};

// Ворон (эпический): тёмный плащ с капюшоном
const raven = heroHumanoid(
  [
    '..dddd..', '.dddddd.', '.dsksksd', '.dsssdd.', '..ssss..', '..eeee..',
    '.ddddddd', '.ddeedd.', 'ddddddd.', 'dddddddd', '.dddddd.', '..dddd..',
  ],
  { d: '#2c3f66', s: '#e0c3a0', k: '#0d1020', e: '#1a2238' },
  LEGS.raven,
);

// Грон (мифический): синий маг бури с жёлтой молнией на груди
const thunder = heroHumanoid(
  [
    '..hhhh..', '.hhhhhh.', '.hsksksh', '.hssssh.', '..ssss..', '.yyyyyy.',
    '.bbbbbb.', 'bbbbbbbb', 'bbbbbbbb', 'bbbyybbb', 'bbbbbbbb', '.bbbbbb.',
  ],
  { h: '#3a5a9a', s: '#e8d2b0', k: '#101a30', y: '#ffe36b', b: '#2f7fd6' },
  LEGS.thunder,
);

// Аврелия (легендарный): золотой доспех, белая накидка
const aurel = heroHumanoid(
  [
    '..gggg..', '.gGGGGg.', '.gsksksg', '.gssssg.', '..ssss..', '.GgGGgG.',
    '.wwwwww.', 'wwwwwwww', 'wwgwwgww', 'wwwwwwww', '.wwwwww.', '..gggg..',
  ],
  { g: '#c99a2e', G: '#ffd966', s: '#f2d6b8', k: '#1d1608', w: '#f0f0f8' },
  LEGS.aurel,
);

export const HERO_SPRITES: Record<string, SpriteSrc> = { knight, rogue, wizard, engineer, paladin, hunter, berserker, raven, thunder, aurel };
// ---------- НОВЫЕ ВРАГИ И БОСС (варианты с собственным рисунком) ----------
// Гоблин-громила: шлем, плечи, кожаный доспех
const goblinBrute = humanoid(
  [
    '.....iii', '....iIii', '...iiiii', '..iIIIII', '..gggggg', '..gegggg',
    '..gggtgg', '..GGGGGG', '.wwwwwww', '.wWwwwwW', '..bbbbbb', '...wwwww',
  ],
  { g: '#5d9c3a', G: '#3c6e26', i: '#9aa0b4', I: '#5b6075', e: '#ffe14a', t: '#f5f5e0', w: '#6b3f20', W: '#3e2410', b: '#3a3f52', p: '#5c3a1c', q: '#44290f', f: '#2b1a0a' },
);

// Костяной лучник: капюшон поверх черепа
const boneArcher = humanoid(
  [
    '......cc', '.....cCC', '....cCCc', '...cwwwc', '...cwkwk', '....wwWW',
    '.....wWW', '.......W', '..wwwWwk', '.w.wkWwk', '.w.wWkWk', '....wwWW',
  ],
  { c: '#3a3050', C: '#4f4268', w: '#f0ebdc', W: '#b9b29c', k: '#1b1b24', p: '#e0dac6', q: '#b9b29c', f: '#cfc9b4' },
);

// Кровавая летучая мышь: те же крылья, но алые с жёлтыми глазами
const bloodBat: SpriteSrc = { w: 16, frames: [batA, batB], pal: { p: '#b0203a', P: '#e8506a', d: '#4a0c18', e: '#ffe14a', f: '#ffffff' } };

// Ледяной культист: синяя мантия
const frostMage: SpriteSrc = {
  w: 16,
  frames: mage.frames,
  pal: { d: '#16344a', R: '#5ec8ff', r: '#2a6a9a', k: '#06101a', e: '#e8fbff' },
};

// Клыкач: тёмный вепрь с белыми клыками
const boarTusker: SpriteSrc = {
  w: 16,
  frames: boar.frames,
  pal: { b: '#5a3a22', B: '#3a2414', t: '#fffbe0', e: '#ff3a2a', n: '#c08060', k: '#1a0a0a', d: '#1a120a' },
};

// Огр-страж: стальной доспех поверх огра
const ogreGuard: SpriteSrc = {
  w: 20,
  frames: ogre.frames,
  pal: { g: '#7d8a9a', G: '#4a5566', e: '#ffdd33', x: '#e8f0f8', c: '#9aa6b4', b: '#d8e0ea', d: '#2a2e36' },
};

// Костяной король: 24 px, золотая корона и рёбра
const boneKing: SpriteSrc = {
  w: 24,
  frames: [[
    '...y...y...y', '...yy..yy..y', '..yYyyYyyYyy', '..yyyyyyyyyy', '...wwwwwwwww', '..wwwwwwwwww',
    '..wwkkwwkkww', '..wwkrwwrkww', '..wwwwwwwwww', '...wwwWWWwww', '....wkWWkw..', '.....WWWW...',
    '.....wwww...', '..wwwWwwWwww', '..w.wWwwWw.w', '..w.wWwwWw.w', '..wwwWwwWwww', '.....wwww...',
    '.....WwwW...', '....wwwwww..', '...wwwwwwww.', '..wwwwwwwwww', '..wwwwwwwwww', '..W..WWWW..W',
  ]],
  pal: { y: '#ffc83d', Y: '#e0462f', w: '#f0ebdc', W: '#b9b29c', k: '#1b1b24', r: '#ff4a4a' },
};

// Огр-тиран: бронзовый огр с рогами
const ogreTyrant: SpriteSrc = {
  w: 20,
  frames: [['.b......b.', ...ogre.frames[0].slice(1)]],
  pal: { g: '#a0603a', G: '#6a3a20', e: '#ff3a1a', x: '#fff4e0', c: '#5a2a1a', b: '#e0a040', d: '#2a1208' },
};

// Владыка Пепла (финальный босс): 24 px, капюшон, корона из пламени, пепельный плащ с трещинами
const finalBoss: SpriteSrc = {
  w: 24,
  frames: [
    [
    '..........fFFf..........', '........fFFffFFf........',
    '...f...fFFf..fFFf...f...', '..fFf.fFFf....fFFf.fFf..',
    '...kddddddddddddddddk...', '..kddddddddddddddddddk..',
    '..kdkeddddddddddddekdk..', '..kdeEddddddddddddEedk..',
    '..kddddddddddddddddddk..', '.kkDDkkkkkkddkkkkkkDDkk.',
    'kDDDDDddddddddddddDDDDDk', 'kDDdddDddddddddddDdddDDk',
    'kDdrdDDddddddddddDDdrdDk', 'kdddrdDddddddddddDdrdddk',
    'kddddddddddddddddddddddk', '..kaaaaaaaaaaaaaaaaaak..',
    '..kaAaaaaaaaaaaaaaaAak..', '...kaaaaaaaaaaaaaaaak...',
    '...kaaaaaaaaaaaaaaaak...', '....kaaaaaaaaaaaaaak....',
    '....kkkkkkkkkkkkkkkk....', 'kkkkkkkkkkkkkkkkkkkkkkkk',
    ],
    [
    '...........FF...........', '........ffFffFff........',
    '..f....fFFf..fFFf....f..', '.fFf.fFFf......fFFf.fFf.',
    '...kddddddddddddddddk...', '..kddddddddddddddddddk..',
    '..kdkeddddddddddddekdk..', '..kdeEddddddddddddEedk..',
    '..kddddddddddddddddddk..', '.kkDDkkkkkkddkkkkkkDDkk.',
    'kDDDDDddddddddddddDDDDDk', 'kDDdddDddddddddddDdddDDk',
    'kDdrdDDddddddddddDDdrdDk', 'kdddrdDddddddddddDdrdddk',
    'kddddddddddddddddddddddk', '..kaaaaaaaaaaaaaaaaaak..',
    '..kaAaaaaaaaaaaaaaaAak..', '...kaaaaaaaaaaaaaaaak...',
    '...kaaaaaaaaaaaaaaaak...', '....kaaaaaaaaaaaaaak....',
    '....kkkkkkkkkkkkkkkk....', 'kkkkkkkkkkkkkkkkkkkkkkkk',
    ],
  ],
  pal: { k: '#120c10', d: '#2a2230', D: '#5a4d60', a: '#6e6a70', A: '#b8b2b0', e: '#ffe14a', E: '#ff6a2a', f: '#ffb040', F: '#ff5a1a', r: '#ff3a1a' },
};

// падающий метеорит (10 px): раскалённая порода, видна при падении на пол
const meteor: SpriteSrc = {
  w: 10,
  frames: [[
    '...kkkk...', '..kRrrRk..', '.kRrroork.', 'kRroyyoRrk', 'kroyyywoRk',
    'kroywwyork', 'kRroyyorRk', '.kRrrooRk.', '..kRrrRk..', '...kkkk...',
  ]],
  pal: { k: '#1a0c08', R: '#3a1c12', r: '#5a2e1e', o: '#ff7a2a', y: '#ffb040', w: '#fff4c0' },
  outline: null,
};

// Владыка Пепла, фаза 2 (Огненный прилив): рога, лавовый плащ
const finalBoss2: SpriteSrc = {
  w: 24,
  frames: [
    [
    '...kHhk...........khHk..', '....kHHk.........kHHk...',
    '.....kHkkkkkkkk..kHk....', '.....khHdddddddkkHhk....',
    '......kHdddddddkkHk.....', '.......kHddddddkHk......',
    '.....kkdddddddddkk......', '....kDDdddddddddDDk.....',
    '....kDDdddedddeeDDk.....', '....kDDdddddddddDDk.....',
    '...kDDDvVDDDDDDDDVvk....', '...kDDDVDDDvDDDDVDDk.k..',
    '..kfvDVDDDDDDDDvDDDkkfk.', '.kFDDVDDvDDDDDVDDDDvkkFk',
    '..kfVDDDDDDDvVDDDDDDkfk.', '.kFVDvDDDDDDVDDDvDDDkkFk',
    '.kVfDDDDDvDVDDDDDDDDvfk.', '.kFDDDDDDDVDDvDDDDDVDkFk',
    '.kDfDDvDDVDDDDDDDvVDDfk.', 'kDDDDDDDVDvDDDDDDVDDDvk.',
    '.kkkkkkkkkkkkkkkkkkkkk..', '........................',
    ],
    [
    '..khhk.............khhk.', '...kHHk...........kHHk..',
    '....khHkkkkkkkk..kHhk...', '.....kHkdddddddk.kHk....',
    '.....khHdddddddkkHhk....', '......kHdddddddkkHk.....',
    '.....kkdHdddddddHk......', '....kDDdddddddddDDk.....',
    '....kDDdddedddeeDDk.....', '....kDDdddddddddDVk.....',
    '...kDDvVDDDDDDDDVvDk....', '..kkDDVDDDvDDDDVDDDk..k.',
    '.kFkDVDDDDDDDDvDDDDk.kFk', '..kfVDDvDDDDDVDDDDvDkfk.',
    '.kFVDDDDDDDvVDDDDDDDkkFk', '..kfvDDDDDDVDDDvDDDDkfk.',
    '.kFDDDDDvDVDDDDDDDDvDkFk', '.kDfDDDDDVDDvDDDDDVDDfk.',
    '.kFDDvDDVDDDDDDDvVDDDkFk', 'kDDDDDDVDvDDDDDDVDDDvDk.',
    '.kkkkkkkkkkkkkkkkkkkkk..', '........................',
    ],
  ],
  pal: { k: '#140806', d: '#3a1a10', D: '#6a2e18', v: '#ff7a2a', V: '#ffb040', e: '#ffe14a', h: '#d8c7a0', H: '#8a7a5a', f: '#ff5a1a', F: '#ffd05a' },
  outline: null,
};

// Владыка Пепла, фаза 3 (Последнее пламя): объятый пламенем, раскалённое ядро
const finalBoss3: SpriteSrc = {
  w: 24,
  frames: [
    [
    '......kk.kFFkfk.........', '.....kffkkFFfFkk........',
    '....kfFFffFFFFkfk..k....', '...kkFFFFFFFFFdFfkkfk...',
    '..kffFFFFFFFFFdFFffFk...', '...kkkkdddddddddkkkk....',
    '.....kdddddddddddk......', '.....kdddddddddddk......',
    '.....kddddVVVddddk......', '....kddddVVVVVddddk.....',
    '....kdddVeVwVeVdddk.....', '....kdddVVwwwVVdddk.....',
    '....kdddVVwwwVVdddk.....', '....kdddVVwwwVVdddk.....',
    '....kdddVVwwwVVdddk.....', '....kdddVVVwVVVdddk.....',
    '.....kdddVVVVVdddk......', '.....kddddVVVddddk......',
    '.....kdddddddddddk......', '......kdddddddddk.......',
    '......kdddddddddk.......', '.......kkkkkkkkk........',
    ],
    [
    '....kkffffFfFfffk.......', '...kfkFFFFFFFFFFkk.k....',
    '...kFkFFFFFFFFFFffkfk...', '..kfFfFFFFFFFFFFFFfFk...',
    '..kFFFFFFFFFFFFFFFFFk...', '...kkkkdddddddddkkkk....',
    '.....kdddddddddddk......', '.....kdddddddddddk......',
    '.....kddddVVVddddk......', '....kddddVVVVVddddk.....',
    '....kdddVeVwVeVdddk.....', '....kdddVVwwwVVdddk.....',
    '....kdddVVwwwVVdddk.....', '....kdddVVwwwVVdddk.....',
    '....kdddVVwwwVVdddk.....', '....kdddVVVwVVVdddk.....',
    '.....kdddVVVVVdddk......', '.....kddddVVVddddk......',
    '.....kdddddddddddk......', '......kdddddddddk.......',
    '......kdddddddddk.......', '.......kkkkkkkkk........',
    ],
  ],
  pal: { k: '#0a0606', d: '#1e1420', V: '#ff8a3a', w: '#fff4c0', e: '#7fe8ff', f: '#ff5a1a', F: '#ffd05a' },
  outline: null,
};

export const ENEMY_SPRITES: Record<string, SpriteSrc> = { goblin, archer, skeleton, mage, slime, bat, boar, bomber, turret, ogre, slimeKing, lich, goblinBrute, boneArcher, bloodBat, frostMage, boarTusker, ogreGuard, boneKing, ogreTyrant, finalBoss, finalBoss2, finalBoss3 };
// Новогодний декор подземелья: ёлка и подарки — пропы, которые стоят в комнатах
const tree: SpriteSrc = {
  w: 16,
  frames: [[
    '.......yy.......',
    '.......yy.......',
    '.......GG.......',
    '.......GG.......',
    '.......GG.......',
    '......GGGG.b....',
    '.....rGGGG......',
    '......GGGG......',
    '.....ggGGGG.....',
    '.....GGGGGb.....',
    '....yGGGGGG.....',
    '....GGGGGGGG....',
    '....ggyGGGGG....',
    '....GGGGGGGG....',
    '...GGGGGGrGGG...',
    '...GGGGrGGGGG...',
    '...ggggGGGGGG...',
    '......tttt......',
    '......tttt......',
    '......tttt......',
  ]],
  pal: { G: '#1e5a36', g: '#2f7d4c', t: '#5c3a1c', y: '#ffe36b', r: '#d8353b', b: '#5ef2ff' },
  outline: null,
};

const gifts: SpriteSrc = {
  w: 16,
  frames: [[
    '................',
    '.....yyryy......',
    '.....yyryy......',
    '.....rrrrr......',
    '.....yyryy......',
    'rrryryyryy......',
    'rrryrrr.gggrgggg',
    'rrryrrr.gggrgggg',
    'yyyyyyy.rrrrrrrr',
    'rrryrrr.gggrgggg',
    'rrryrrr.gggrgggg',
    'rrryrrr.gggrgggg',
  ]],
  pal: { r: '#b3262e', g: '#2f7a4a', y: '#ffc83d' },
  outline: null,
};

export const PROP_SPRITES: Record<string, SpriteSrc> = {
  crate, barrel, pillar, heart, meteor, tree, gifts,
  chest0: chest('#a8743a', '#7a5028', '#ffd23f'),
  chest1: chest('#8aa0c8', '#5a6e96', '#e8f0ff'),
  chest2: chest('#c9a04a', '#8a6a24', '#ff6a3a'),
};

// первая строка растра, где есть непрозрачный пиксель (0, если пусто)
export function firstVisibleRow(px: Uint8ClampedArray, w: number, h: number): number {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 0) return y;
  }
  return 0;
}

// ---------- rasterizer (pure, works in node and in browser) ----------
export interface Raster { w: number; h: number; px: Uint8ClampedArray }

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function expandRows(src: SpriteSrc, rows: string[]): string[] {
  const mirror = src.mirror !== false;
  const W = mirror ? src.w : Math.max(...rows.map((r) => r.length));
  return rows.map((r) => {
    if (mirror && r.length * 2 === W) return r + r.split('').reverse().join('');
    if (r.length === W) return r;
    if (r.length < W) return r + '.'.repeat(W - r.length);
    return r.slice(0, W);
  });
}

export function raster(src: SpriteSrc, frame: number): Raster {
  const rows = expandRows(src, src.frames[frame]);
  const bw = rows[0].length;
  const bh = rows.length;
  const outline = src.outline === undefined ? OUTLINE : src.outline;
  const pad = outline ? 1 : 0;
  const w = bw + pad * 2;
  const h = bh + pad * 2;
  const px = new Uint8ClampedArray(w * h * 4);
  const solid = new Uint8Array(w * h);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const ch = rows[y][x];
      const col = src.pal[ch];
      if (ch === '.' || !col) continue;
      const [r, g, b] = hex(col);
      const i = ((y + pad) * w + x + pad) * 4;
      px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255;
      solid[(y + pad) * w + x + pad] = 1;
    }
  }
  // объём: расстояние от каждого пикселя до прозрачного фона даёт «поле»;
  // по его градиенту видно, куда смотрит поверхность. Свет сверху-слева: обращённые к нему части светлее,
  // обращённые вниз-вправо — темнее. Сверху вниз добавляется лёгкий градиент. Плавно, без ступенек на контуре.
  if (src.shade !== false) {
    const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? solid[y * w + x] : 0);
    const dist = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) dist[i] = solid[i] ? 99 : 0;
    // расстояние по клеткам (шахматная метрика), два прохода по сетке
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (!solid[i]) continue;
          let d = dist[i];
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy;
            const v = nx >= 0 && ny >= 0 && nx < w && ny < h ? dist[ny * w + nx] : 0;
            if (v + 1 < d) d = v + 1;
          }
          dist[i] = d;
        }
      }
      for (let y = h - 1; y >= 0; y--) {
        for (let x = w - 1; x >= 0; x--) {
          const i = y * w + x;
          if (!solid[i]) continue;
          let d = dist[i];
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy;
            const v = nx >= 0 && ny >= 0 && nx < w && ny < h ? dist[ny * w + nx] : 0;
            if (v + 1 < d) d = v + 1;
          }
          dist[i] = d;
        }
      }
    }
    const D = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? Math.min(dist[y * w + x], 6) : 0);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!solid[y * w + x]) continue;
        const d = Math.min(dist[y * w + x], 6);
        const gx = D(x + 1, y) - D(x - 1, y);
        const gy = D(x, y + 1) - D(x, y - 1);
        const len = Math.hypot(gx, gy);
        // нормаль наружу; свет сверху-слева
        const facing = len > 1e-6 ? (-gx / len) * -0.707 + (-gy / len) * -0.707 : 0;
        const falloff = Math.max(0, 1 - (d - 1) / 4); // у внутренней части почти плоско
        const top = 1 - y / h;
        let k = facing * 0.34 * falloff + (top - 0.5) * 0.08;
        k = Math.max(-0.34, Math.min(0.34, k));
        if (Math.abs(k) < 0.01) continue;
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          const v = px[i + c];
          px[i + c] = k > 0 ? v + (255 - v) * k : v * (1 + k);
        }
      }
    }
  }
  if (outline) {
    const [r, g, b] = hex(outline);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (solid[y * w + x]) continue;
        const n =
          (x > 0 && solid[y * w + x - 1]) || (x < w - 1 && solid[y * w + x + 1]) ||
          (y > 0 && solid[(y - 1) * w + x]) || (y < h - 1 && solid[(y + 1) * w + x]);
        if (n) {
          const i = (y * w + x) * 4;
          px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255;
        }
      }
    }
  }
  return { w, h, px };
}
