import { createSeededRng, getDailyClearRateLabel, getDailyDateKey } from './leaderboard';
import type { BlockColor, Bumper, HelperKind, HelperNode, LevelSpec, PixelBlock } from './types';

export const TABLE_W = 400;
export const TABLE_H = 680;
export const WALL_LEFT = 22;
export const WALL_RIGHT = 378;
export const DOME_TOP = 32;
export const BLOCK_SIZE = 21;

const CHAR_COLOR: Record<string, BlockColor> = {
  P: 'pink',
  V: 'purple',
  Y: 'yellow',
  B: 'blue',
  O: 'orange',
  M: 'mint',
  R: 'red',
  C: 'cream',
  D: 'dark',
};

interface MosaicTemplate {
  name: string;
  tag: string;
  rows: string[];
  bumpers: Array<{ x: number; y: number }>;
  helpers: Array<{ kind: HelperKind; x: number; y: number }>;
}

const MOSAICS: MosaicTemplate[] = [
  {
    name: 'Ruby Heart',
    tag: 'Daily Hit',
    rows: [
      'BBBBBBBBBBB',
      'BBRRBBBRRBB',
      'BRPPRBPRPBB',
      'BRPPPRPPPRB',
      'BBVPPPPPVBB',
      '.BBVVPVVBB.',
      '..BBVVVBB..',
      '...BBVBB...',
      '....BBB....',
    ],
    bumpers: [{ x: 50, y: 204 }, { x: 350, y: 204 }, { x: 100, y: 332 }, { x: 300, y: 332 }],
    helpers: [{ kind: 'bee', x: 200, y: 368 }],
  },
  {
    name: 'Candy Cross',
    tag: 'Classic',
    rows: [
      '...YYYY...',
      '...YYYY...',
      '...YYYY...',
      'YYYVVVVYYY',
      'YYVVPPVVYY',
      'YYYVVVVYYY',
      '...YYYY...',
      '...YYYY...',
    ],
    bumpers: [{ x: 50, y: 206 }, { x: 350, y: 206 }, { x: 112, y: 315 }, { x: 288, y: 315 }],
    helpers: [{ kind: 'flower', x: 200, y: 368 }],
  },
  {
    name: 'Sunny Smiley',
    tag: 'Warm-Up',
    rows: [
      '..YYYYYY..',
      '.YYOYYOYY.',
      'YYYOYYOYYY',
      'YYYYYYYYYY',
      'YDDYYYYDDY',
      'YYDDDDDDYY',
      '.YYYYYYYY.',
      '..YYYYYY..',
    ],
    bumpers: [{ x: 108, y: 365 }, { x: 292, y: 365 }],
    helpers: [],
  },
  {
    name: 'Golden Crown',
    tag: 'Sparkle',
    rows: [
      'Y....Y....Y',
      'YY..YYY..YY',
      'YYOYYYYYOYY',
      'YYYYRYYRYYY',
      'YYBYYYYYBYY',
      'OOOOOOOOOOO',
      'OYYBYYYBYYO',
      'OOOOOOOOOOO',
    ],
    bumpers: [{ x: 50, y: 184 }, { x: 350, y: 184 }, { x: 200, y: 374 }],
    helpers: [{ kind: 'mushroom', x: 112, y: 360 }, { kind: 'flower', x: 288, y: 360 }],
  },
  {
    name: 'Shiba Smile',
    tag: 'Cute',
    rows: [
      'OO.......OO',
      'OOO.OOO.OOO',
      'OOCOOOOOCOO',
      'OODDDDDDDOO',
      'OCDDCDDCCDO',
      'OCCCCDCCCCO',
      '.CCCPDCCCC.',
      '..CCCCCCC..',
    ],
    bumpers: [{ x: 200, y: 142 }, { x: 98, y: 350 }, { x: 302, y: 350 }],
    helpers: [{ kind: 'bee', x: 200, y: 368 }],
  },
  {
    name: 'Sakura Bloom',
    tag: 'Spring',
    rows: [
      '...PPPPP...',
      '..PPCCCPP..',
      'PPPPCPCPPPP',
      'PPPCYYYCPPP',
      '.PPCYYYCPP.',
      '..PPPCPPP..',
      '...PPPPP...',
      '....MMM....',
    ],
    bumpers: [{ x: 50, y: 202 }, { x: 350, y: 202 }, { x: 104, y: 348 }, { x: 296, y: 348 }],
    helpers: [{ kind: 'flower', x: 150, y: 374 }, { kind: 'bee', x: 250, y: 374 }],
  },
  {
    name: 'Star Rocket',
    tag: 'Boost',
    rows: [
      '....RRR....',
      '...RPPPR...',
      '..CCCCCCC..',
      '..CCBBBCC..',
      '..CCBBBCC..',
      '.BCCCCCCCB.',
      'BBCCCCCCBBB',
      '..OY.Y.YO..',
      '...OO.OO...',
    ],
    bumpers: [{ x: 50, y: 212 }, { x: 350, y: 212 }, { x: 200, y: 378 }],
    helpers: [{ kind: 'mushroom', x: 100, y: 350 }, { kind: 'bee', x: 300, y: 350 }],
  },
  {
    name: 'Magic Shroom',
    tag: 'Garden',
    rows: [
      '..RRRRRRR..',
      '.RRCWRRCRR.',
      'RRCCRRRCCRR',
      'RRRRRCRRRRR',
      'RRRRRRRRRRR',
      '...CCCCC...',
      '...CDCDC...',
      '...CCCCC...',
    ],
    bumpers: [{ x: 50, y: 222 }, { x: 350, y: 222 }, { x: 108, y: 342 }, { x: 292, y: 342 }],
    helpers: [{ kind: 'mushroom', x: 200, y: 368 }, { kind: 'flower', x: 118, y: 392 }],
  },
  {
    name: 'Crystal Gem',
    tag: 'Pro',
    rows: [
      '..BBBBBBB..',
      '.BMMBBMMBB.',
      'BMMCBBCMMBB',
      'BBBBBBBBBBB',
      '.BMMVVMMBB.',
      '..BVVVVBB..',
      '...BVVBB...',
      '....BBB....',
    ],
    bumpers: [{ x: 50, y: 198 }, { x: 350, y: 198 }, { x: 96, y: 332 }, { x: 304, y: 332 }],
    helpers: [{ kind: 'flower', x: 152, y: 370 }, { kind: 'bee', x: 248, y: 370 }],
  },
  {
    name: 'Pixel Dragon',
    tag: 'Boss',
    rows: [
      'MM..MMM..MM',
      'MMMMMMMMMMM',
      'MMODDDDDOMM',
      'MMMDYYYDMMM',
      'MMMMOOOMMMM',
      '.VMMYYMMMV.',
      '..VMMMMMV..',
      '...VOOOV...',
      '....VVV....',
    ],
    bumpers: [{ x: 50, y: 235 }, { x: 350, y: 235 }, { x: 104, y: 350 }, { x: 296, y: 350 }],
    helpers: [{ kind: 'flower', x: 200, y: 376 }, { kind: 'mushroom', x: 112, y: 398 }, { kind: 'bee', x: 288, y: 398 }],
  },
];

export function getLevelSpec(level: number, dateKey: string = getDailyDateKey()): LevelSpec {
  const safe = Math.max(1, Math.floor(level) || 1);
  if (safe <= MOSAICS.length) {
    const m = MOSAICS[safe - 1];
    return {
      level: safe,
      name: m.name,
      tag: safe === 1 ? `${getDailyClearRateLabel(dateKey)} Clear` : m.tag,
      rewardCoins: 40 + (safe - 1) * 18,
      freeMultiball: safe === 1 ? 1 : 0,
      freeFireball: safe === 1 ? 1 : 0,
      freeShield: safe === 1 ? 1 : 0,
      isDailyChallenge: safe === 1,
    };
  }
  return {
    level: safe,
    name: `Mosaic Remix ${safe - MOSAICS.length}`,
    tag: 'Expert',
    rewardCoins: 200 + (safe - MOSAICS.length) * 20,
    freeMultiball: 0,
    freeFireball: 0,
    freeShield: 0,
    isDailyChallenge: false,
  };
}

function buildEndlessRows(level: number, seed: string): string[] {
  const rng = createSeededRng(`mosaic:${seed}:${level}`);
  const palette = ['P', 'V', 'Y', 'B', 'O', 'M', 'R'];
  const c1 = palette[Math.floor(rng() * palette.length)];
  const c2 = palette[(Math.floor(rng() * (palette.length - 1)) + palette.indexOf(c1) + 1) % palette.length];
  const c3 = palette[Math.floor(rng() * palette.length)];
  const rows: string[] = [];
  for (let r = 0; r < 9; r++) {
    let row = '';
    for (let c = 0; c < 6; c++) {
      const keep = rng() > (r === 0 || r === 8 ? 0.35 : 0.16);
      row += keep ? (c % 2 === 0 ? c1 : r % 2 === 0 ? c2 : c3) : '.';
    }
    const mirror = row.slice(0, 5).split('').reverse().join('');
    rows.push(row + mirror);
  }
  return rows;
}

export function buildLevelGeometry(
  level: number,
  seed: string = getDailyDateKey(),
): { blocks: PixelBlock[]; bumpers: Bumper[]; helpers: HelperNode[] } {
  const safe = Math.max(1, Math.floor(level) || 1);
  const tpl = safe <= MOSAICS.length ? MOSAICS[safe - 1] : null;
  const rows = tpl ? tpl.rows : buildEndlessRows(safe, seed);
  const cols = rows[0].length;
  const gap = 2;
  const cell = BLOCK_SIZE + gap;
  const totalW = cols * cell - gap;
  const startX = Math.round((TABLE_W - totalW) / 2);
  const startY = 112;

  const blocks: PixelBlock[] = [];
  let id = 1;
  rows.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === '.' || !CHAR_COLOR[ch]) continue;
      blocks.push({
        id: id++,
        x: startX + c * cell,
        y: startY + r * cell,
        w: BLOCK_SIZE,
        h: BLOCK_SIZE,
        color: CHAR_COLOR[ch],
        hp: safe >= 7 && (ch === 'B' || ch === 'V') ? 2 : 1,
        alive: true,
        hitFlash: 0,
      });
    }
  });

  const bumperCoords = tpl
    ? tpl.bumpers
    : [{ x: 50, y: 210 }, { x: 350, y: 210 }, { x: 104, y: 348 }, { x: 296, y: 348 }];
  const bumpers: Bumper[] = bumperCoords.map((pt, i) => ({ id: i + 1, x: pt.x, y: pt.y, r: 17, flash: 0 }));

  const helperDefs = tpl
    ? tpl.helpers
    : [{ kind: 'flower' as HelperKind, x: 148, y: 382 }, { kind: 'bee' as HelperKind, x: 252, y: 382 }];
  const helpers: HelperNode[] = helperDefs.map((h, i) => ({
    id: i + 1,
    kind: h.kind,
    x: h.x,
    y: h.y,
    r: 17,
    cooldown: 0,
    flash: 0,
  }));

  return { blocks, bumpers, helpers };
}
