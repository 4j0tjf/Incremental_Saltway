// 3/4 art from the pixel sheets in design/art (copied to public/art). Every sheet is read in
// 32 px cells with no gaps; connection sheets pick one of 16 cells by N=1 E=2 S=4 W=8.
// Every object is drawn from its ground footprint plus a rise in pixels (principle 1).
// Until a sheet arrives a flat colour stands in, so the game never waits on art.
import type { Item } from '../sim/data';
import { T, type Building, type Decor, type Dir } from '../sim/types';
import type { TileLook } from './look';

export const TILE = 32;
type Ctx = CanvasRenderingContext2D;
export type Icons = Record<string, HTMLImageElement>;

/** How far each kind rises above its footprint, in pixels. Machine sheets are 64 × 96: a 64 × 64 base and 32 above. */
export const RISE: Record<string, number> = {
  dock: 0, intake: 32, wheel: 32, press: 32, shipper: 32, buoy: 16, house: 48, tree: 64, crate: 16, prop: 0, boat: 0, post: 16,
};

/** Pixel sheets, rasterised once on load. */
export const art: Record<string, HTMLCanvasElement> = {};
export const ART_NAMES = [
  'canals', 'canals-run', 'sea', 'ground', 'flat', 'spring', 'world/salt', 'salt-crack', 'damage', 'crystals',
  'walk-1', 'walk-2', 'walk-3', 'walk-4', 'scrape-1', 'scrape-2', 'scrape-3', 'scrape-4', 'raft',
  'unit-pump', 'unit-wheel', 'unit-press', 'unit-dock', 'unit-pump-run', 'unit-wheel-run', 'unit-press-run', 'unit-dock-run', 'platform', 'bridge',
  'world/buoy', 'flow', 'cargo', 'status', 'blocked', 'place', 'fx',
  'house-red', 'house-blue', 'house-small-red', 'house-small-blue', 'tree', 'crate', 'village', 'boat',
  'post-box', 'post-gull', 'post-mail', 'pin',
  'saltling', 'rake-pulse', 'gauge', 'salt-loot',
];

export function loadArt(base: string) {
  for (const n of ART_NAMES) {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d')!.drawImage(img, 0, 0);
      art[n] = c;
    };
    img.src = `${base}${n}.svg`;
  }
}

const C = {
  ink: '#482418',
  sea: '#0b6f99',
  canal: '#00afa9',
  sand: '#f6cd67',
  grass: '#86c25a',
  flat: '#ecc08e',
  salt: ['#fdf2ec', '#f8e8df', '#f3ddd2'],
  bank: { ground: '#e9b95a', grass: '#6e9e43', salt: '#ffd5bd', flat: '#d49a6a' } as Record<string, string>,
};

const rect = (ctx: Ctx, x: number, y: number, w: number, h: number, fill: string) => {
  ctx.fillStyle = fill;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

/** Draw cell i of a sheet laid out in rows of `cols` cells of w × h. Returns false if the sheet is not loaded. */
function cell(ctx: Ctx, name: string, i: number, cols: number, w: number, h: number, dx: number, dy: number, ox = 0, oy = 0): boolean {
  const sheet = art[name];
  if (!sheet) return false;
  ctx.drawImage(sheet, ox + (i % cols) * w, oy + Math.floor(i / cols) * h, w, h, Math.round(dx), Math.round(dy), w, h);
  return true;
}

/** Frame index for a looping animation at `fps`. */
export const frameAt = (time: number, fps: number, n: number) => Math.floor(time * fps) % n;

const SAND = [0, 1, 2];
const GRASS = [3, 4, 7];
const MIXED = [5, 6];

function drawGround(ctx: Ctx, l: TileLook, px: number, py: number) {
  // design/art/ground.svg: 3 sand, 5 grassy cells, then 16 sand edges by the sides that meet salt.
  let i: number;
  if (l.field === 'grass') i = GRASS[l.variant % 3];
  else if (l.field === 'mixed') i = MIXED[l.variant % 2];
  else i = l.saltSides ? 8 + l.saltSides : SAND[l.variant % 3];
  if (!cell(ctx, 'ground', i, 4, TILE, TILE, px, py)) rect(ctx, px, py, TILE, TILE, l.field === 'sand' ? C.sand : C.grass);
}

/** The inner wall of a bank that is not salt: the sheets draw salt, so lay the bank's own colour over it. */
function recolourBank(ctx: Ctx, l: TileLook, px: number, py: number) {
  if (!l.northBank || l.northBank === 'salt') return;
  rect(ctx, px, py, TILE, 6, C.bank[l.northBank]);
  rect(ctx, px, py + 6, TILE, 2, 'rgba(0,0,0,0.22)');
}

/** Damage stage 0..2 from the fraction of the tile already scraped, or -1. */
export const damageStage = (d: number) => (d <= 0 ? -1 : Math.max(0, Math.min(2, Math.ceil(d * 3 - 1e-6) - 1)));

export function drawTile(ctx: Ctx, l: TileLook, px: number, py: number, time: number) {
  switch (l.type) {
    case T.Sea: {
      // design/art/sea.svg: four wave frames, then 16 coast cells by the sides that meet land.
      const i = l.closed ? 4 + l.closed : frameAt(time, 4, 4);
      if (!cell(ctx, 'sea', i, 4, TILE, TILE, px, py)) rect(ctx, px, py, TILE, TILE, C.sea);
      recolourBank(ctx, l, px, py);
      break;
    }
    case T.Canal: {
      // design/art/canals-run.svg: four copies of the 16-cell canal sheet side by side, one per frame.
      const f = frameAt(time, 4, 4);
      if (!cell(ctx, 'canals-run', l.closed, 4, TILE, TILE, px, py, f * 128) && !cell(ctx, 'canals', l.closed, 4, TILE, TILE, px, py)) {
        rect(ctx, px, py, TILE, TILE, C.canal);
      }
      recolourBank(ctx, l, px, py);
      break;
    }
    case T.Ground:
      drawGround(ctx, l, px, py);
      break;
    case T.Spring:
      drawGround(ctx, l, px, py);
      cell(ctx, 'spring', frameAt(time, 8, 4), 4, TILE, TILE, px, py);
      break;
    case T.Flat: {
      // Scraped but dry, one step below the crust: the lower row shows the salt wall to the north.
      const wall = l.northBank === 'salt';
      if (!cell(ctx, 'flat', (l.variant % 2) + (wall ? 2 : 0), 2, TILE, TILE, px, py)) rect(ctx, px, py, TILE, TILE, C.flat);
      break;
    }
    case T.Salt: {
      const h = Math.max(0, Math.min(2, l.hardness - 1));
      if (!cell(ctx, 'world/salt', h * 4 + l.variant, 4, TILE, TILE, px, py)) rect(ctx, px, py, TILE, TILE, C.salt[h]);
      // The blue crack runs on into each neighbour it continues to (design/art/salt-crack.svg).
      if (l.crack) cell(ctx, 'salt-crack', l.crackLinks, 4, TILE, TILE, px, py);
      const stage = damageStage(l.damage);
      if (stage >= 0) cell(ctx, 'damage', stage, 3, TILE, TILE, px, py);
      break;
    }
  }
}

/** A crystal cluster on hard crust, so hardness shows before the first hit. */
export function drawCrystal(ctx: Ctx, px: number, py: number) {
  const c = art.crystals;
  if (c) ctx.drawImage(c, px - 2, py - 12);
}

const SHEET: Record<string, string> = { intake: 'unit-pump', wheel: 'unit-wheel', press: 'unit-press', shipper: 'unit-dock' };
const ICON: Record<string, string> = { intake: 'pump', wheel: 'gear', press: 'press', shipper: 'dock' };
const FALLBACK: Record<string, string> = { intake: '#4f7fc0', wheel: '#8b5e34', press: '#9aa5b1', shipper: '#b07a43' };
const STATUS_CELL: Record<string, number> = { full: 0, blocked: 1, power: 2 };

/** A machine on its wooden platform. flat=true in build mode: only the 2 × 2 base and an icon remain (board 10). */
export function drawBuilding(ctx: Ctx, b: Building, fx: number, fy: number, icons: Icons, time: number, flat: boolean) {
  if (b.kind === 'buoy') return drawBuoy(ctx, fx, fy, b.dir, time, flat);
  if (!SHEET[b.kind]) return;
  const fw = b.w * TILE;
  const fh = b.h * TILE;
  const base = art.platform;
  if (base) ctx.drawImage(base, fx, fy, fw, fh);
  else rect(ctx, fx, fy, fw, fh, '#b9733a');
  if (flat) {
    const img = icons[ICON[b.kind]];
    if (img?.complete) ctx.drawImage(img, fx + fw / 2 - 16, fy + fh / 2 - 16, 32, 32);
    return;
  }
  ctx.fillStyle = 'rgba(60,20,10,0.25)';
  ctx.fillRect(fx + 4, fy + fh - 6, fw - 8, 6);
  // Working machines run their four frames at 8 fps; a stopped one keeps the first (design/README.md).
  const f = b.busy ? frameAt(time + b.id * 0.13, 8, 4) : 0;
  const top = fy + fh - 96;
  if (!cell(ctx, `${SHEET[b.kind]}-run`, f, 4, 64, 96, fx, top)) {
    const still = art[SHEET[b.kind]];
    if (still) ctx.drawImage(still, fx, top);
    else rect(ctx, fx, fy - RISE[b.kind], fw, fh, FALLBACK[b.kind]);
  }
  const st = STATUS_CELL[b.status];
  if (st !== undefined) {
    // Full (striped box), stopped (circle) or no power (bolt), bobbing over the machine (design/art/status.svg).
    const bob = frameAt(time, 2, 2);
    if (!cell(ctx, 'status', st, 3, 20, 20, fx + fw - 24, top - 6 - bob)) rect(ctx, fx + fw - 20, top - 6, 14, 14, '#A64018');
  }
}

const DIR_ROW: Record<Dir, number> = { 0: 0, 1: 1, 2: 2, 3: 3 };

function drawBuoy(ctx: Ctx, fx: number, fy: number, dir: Dir, time: number, flat: boolean) {
  // design/art/world/buoy.svg: rows north, east, south, west; two bobbing frames each, 32 × 48.
  if (!cell(ctx, 'world/buoy', DIR_ROW[dir] * 2 + frameAt(time, 4, 2), 2, 32, 48, fx, fy - 16)) {
    rect(ctx, fx + 8, fy, 16, 24, '#e2533b');
  }
  if (flat) drawArrow(ctx, fx, fy, dir, '#FFB647');
}

/** A small arrow on a tile showing a buoy's direction, outlined in ink so it reads on water and salt. */
export function drawArrow(ctx: Ctx, fx: number, fy: number, dir: Dir, color: string) {
  const cx = fx + 16;
  const cy = fy + 16;
  const [ax, ay] = [[0, -1], [1, 0], [0, 1], [-1, 0]][dir];
  const tipX = cx + ax * 15;
  const tipY = cy + ay * 15;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - ax * 8 + ay * 6, tipY - ay * 8 + ax * 6);
  ctx.lineTo(tipX - ax * 8 - ay * 6, tipY - ay * 8 - ax * 6);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** Flow chevrons on a canal tile (design/art/flow.svg, north, east, south, west). */
export function drawFlowMark(ctx: Ctx, fx: number, fy: number, dir: Dir) {
  cell(ctx, 'flow', dir, 4, TILE, TILE, fx, fy);
}

/** A crate of cargo floating on the canal, centred on (cx, cy) (design/art/cargo.svg). */
export function drawItem(ctx: Ctx, item: Item, cx: number, cy: number, time = 0) {
  const i = (item === 'salt' ? 0 : 2) + frameAt(time + cx * 0.01, 4, 2);
  if (cell(ctx, 'cargo', i, 4, 16, 16, cx - 8, cy - 8)) return;
  rect(ctx, cx - 6, cy - 5, 12, 10, item === 'salt' ? '#ffffff' : '#e48a5a');
}

/** The stopped tile of a cut canal: a blinking ✕ (design/art/blocked.svg). */
export function drawBlocked(ctx: Ctx, cx: number, cy: number, time: number) {
  if (frameAt(time, 2, 2)) return;
  if (!cell(ctx, 'blocked', 0, 1, TILE, TILE, cx - 16, cy - 16)) rect(ctx, cx - 8, cy - 8, 16, 16, '#A64018');
}

/**
 * The build footprint: green or red fill with corner brackets, stretched from one 32 px cell
 * so the brackets keep their size on a 2 × 2 base (design/art/place.svg).
 */
export function drawPlace(ctx: Ctx, x: number, y: number, w: number, h: number, ok: boolean) {
  const sheet = art.place;
  if (!sheet) {
    rect(ctx, x, y, w, h, ok ? 'rgba(34,99,75,0.4)' : 'rgba(166,64,24,0.45)');
    return;
  }
  const sx = ok ? 0 : 32;
  const b = 10;
  const m = TILE - 2 * b;
  const cols = [[0, b, 0, b], [b, m, b, w - 2 * b], [TILE - b, b, w - b, b]];
  const rows = [[0, b, 0, b], [b, m, b, h - 2 * b], [TILE - b, b, h - b, b]];
  for (const [csx, csw, cdx, cdw] of cols) {
    for (const [rsy, rsh, rdy, rdh] of rows) ctx.drawImage(sheet, sx + csx, rsy, csw, rsh, x + cdx, y + rdy, cdw, rdh);
  }
}

/** One cell of design/art/fx.svg: 'chip' 8 × 8 (4 kinds), 'splash' and 'dust' 32 × 32 (4 frames). */
export function drawFx(ctx: Ctx, kind: 'chip' | 'splash' | 'dust', i: number, x: number, y: number) {
  if (kind === 'chip') return cell(ctx, 'fx', i, 4, 8, 8, x - 4, y - 4);
  return cell(ctx, 'fx', i, 4, 32, 32, x - 16, y - 16, 0, kind === 'splash' ? 8 : 40);
}

/** The pier at the dock: the board's wooden bridge, 64 × 120, centred on the 2 × 3 footprint. */
export function drawDock(ctx: Ctx, fx: number, fy: number, w: number, h: number) {
  const pier = art.bridge;
  if (pier) {
    ctx.drawImage(pier, fx + (w * TILE - pier.width) / 2, fy + (h * TILE - pier.height) / 2);
    return;
  }
  rect(ctx, fx - 4, fy, w * TILE + 4, h * TILE, '#a6763f');
}

const HOUSE = (o: Decor) => `house-${o.w >= 4 ? '' : 'small-'}${o.variant ? 'blue' : 'red'}`;

/** Where a piece of scenery is drawn, for fading it when the character walks behind. */
export function decorRect(o: Decor, fx: number, fy: number): [number, number, number, number] {
  const fw = o.w * TILE;
  const fh = o.h * TILE;
  if (o.kind === 'house') return [fx, fy + fh - 112, fw, 112];
  if (o.kind === 'tree') return [fx - 16, fy + TILE - 96, 64, 96];
  if (o.kind === 'crate') return [fx, fy - 16, TILE, 48];
  if (o.kind === 'post') return o.variant === 2 ? [fx - 6, fy - 14, 44, 46] : [fx, fy - 16, TILE, 48];
  return [fx, fy, fw, fh];
}

/** Draw a loaded sheet whole, scaled, its bottom centre at (cx, bottom). */
function whole(ctx: Ctx, name: string, cx: number, bottom: number, scale = 1): boolean {
  const sheet = art[name];
  if (!sheet) return false;
  const w = sheet.width * scale;
  const h = sheet.height * scale;
  ctx.drawImage(sheet, Math.round(cx - w / 2), Math.round(bottom - h), Math.round(w), Math.round(h));
  return true;
}

/**
 * The post office's props (design/art/post-*.svg): mailboxes, Morae the gull courier, the wet envelope
 * waiting on the path and the test buoy (letters 01 and 03).
 */
function drawPostProp(ctx: Ctx, o: Decor, fx: number, fy: number, time: number) {
  const cx = fx + TILE / 2;
  const bottom = fy + TILE;
  switch (o.variant) {
    case 0:
    case 1:
      if (!whole(ctx, 'post-box', cx, bottom - 2)) rect(ctx, fx + 8, fy - 4, 16, 30, '#c4363a');
      break;
    case 2:
      ctx.fillStyle = 'rgba(60,20,10,0.22)';
      ctx.beginPath();
      ctx.ellipse(cx, bottom - 3, 13, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!whole(ctx, 'post-gull', cx, bottom - 2, 0.75)) rect(ctx, fx + 6, fy - 10, 20, 36, '#ffffff');
      break;
    case 3: {
      // Wet and bobbing a little, with a glint so it reads from across the dock.
      const bob = Math.round(Math.sin(time * 3) * 2);
      if (!whole(ctx, 'post-mail', cx, bottom - 6 + bob, 0.75)) rect(ctx, fx + 6, fy + 10, 20, 14, '#fff4da');
      if (frameAt(time, 2, 2)) rect(ctx, fx + 22, fy + 6 + bob, 3, 3, '#ffffff');
      break;
    }
    default:
      drawBuoy(ctx, fx, fy, (o.variant - 4) as Dir, time, false);
  }
}

/** An oil barrel for letter 03: a small brown drum with two hoops. */
export function drawBarrel(ctx: Ctx, cx: number, cy: number) {
  rect(ctx, cx - 7, cy - 9, 14, 18, '#482418');
  rect(ctx, cx - 6, cy - 8, 12, 16, '#a6683a');
  rect(ctx, cx - 6, cy - 5, 12, 2, '#5c3420');
  rect(ctx, cx - 6, cy + 3, 12, 2, '#5c3420');
  rect(ctx, cx - 3, cy - 8, 2, 16, '#c98a52');
}

/** A folded paper boat (letters 02 and 26). */
export function drawPaperBoat(ctx: Ctx, cx: number, cy: number, time: number) {
  const bob = Math.round(Math.sin(time * 5) * 1.5);
  const y = cy + bob;
  ctx.fillStyle = '#482418';
  ctx.beginPath();
  ctx.moveTo(cx - 12, y - 2);
  ctx.lineTo(cx + 12, y - 2);
  ctx.lineTo(cx + 7, y + 5);
  ctx.lineTo(cx - 7, y + 5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 1, y - 13);
  ctx.lineTo(cx + 8, y - 2);
  ctx.lineTo(cx - 8, y - 2);
  ctx.closePath();
  ctx.fill();
  rect(ctx, cx - 10, y - 1, 20, 4, '#fffbee');
  ctx.fillStyle = '#f2ead0';
  ctx.beginPath();
  ctx.moveTo(cx - 1, y - 11);
  ctx.lineTo(cx + 6, y - 2);
  ctx.lineTo(cx - 6, y - 2);
  ctx.closePath();
  ctx.fill();
}

/** The bridge bell on 물때섬: a brass bell on a post, swinging after a ring. */
export function drawBell(ctx: Ctx, cx: number, bottom: number, swing: number) {
  rect(ctx, cx - 3, bottom - 46, 6, 46, '#482418');
  rect(ctx, cx - 2, bottom - 45, 4, 44, '#9c6b3a');
  rect(ctx, cx - 3, bottom - 48, 20, 5, '#482418');
  ctx.save();
  ctx.translate(cx + 12, bottom - 43);
  ctx.rotate(Math.sin(swing * 18) * 0.5 * Math.max(0, 1 - swing));
  rect(ctx, -9, 2, 18, 16, '#482418');
  rect(ctx, -7, 3, 14, 13, '#f0b83c');
  rect(ctx, -5, 4, 4, 9, '#ffe08a');
  rect(ctx, -11, 16, 22, 4, '#482418');
  rect(ctx, -2, 19, 4, 4, '#482418');
  ctx.restore();
}

/** The marker over the tracked mission's next spot, bobbing (design/art/pin.svg). */
export function drawPin(ctx: Ctx, cx: number, bottom: number, time: number) {
  const bob = Math.round(Math.sin(time * 4) * 3);
  if (!whole(ctx, 'pin', cx, bottom + bob)) rect(ctx, cx - 8, bottom - 20 + bob, 16, 20, '#44d3cb');
}

export function drawDecor(ctx: Ctx, o: Decor, fx: number, fy: number, time = 0) {
  const fw = o.w * TILE;
  const fh = o.h * TILE;
  switch (o.kind) {
    case 'house':
      if (!cell(ctx, HOUSE(o), 0, 1, fw, 112, fx, fy + fh - 112)) rect(ctx, fx, fy - 48, fw, fh + 48, o.variant ? '#3e63ad' : '#c4563a');
      break;
    case 'tree':
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(fx + 16, fy + 28, 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!cell(ctx, 'tree', o.variant % 2, 2, 64, 96, fx - 16, fy + TILE - 96)) rect(ctx, fx, fy - 32, TILE, 64, '#3f9a4a');
      break;
    case 'crate':
      if (!cell(ctx, 'crate', o.variant % 3, 3, TILE, 48, fx, fy - 16)) rect(ctx, fx + 4, fy, 24, 28, '#b98a52');
      break;
    case 'prop':
      cell(ctx, 'village', o.variant, 4, TILE, TILE, fx, fy);
      break;
    case 'boat':
      if (!cell(ctx, 'boat', frameAt(time, 2, 2), 2, 64, TILE, fx, fy)) rect(ctx, fx, fy + 8, fw, 20, '#c4563a');
      break;
    case 'post':
      drawPostProp(ctx, o, fx, fy, time);
      break;
  }
}

export const PLAYER_COLORS = ['#FFCC50', '#81D4FF', '#FF9585', '#AEEA82'];

export function playerRect(px: number, py: number): [number, number, number, number] {
  return [px - 18, py - 50, 36, 56];
}

/** Sheet row for each facing: the walk and scrape sheets run front, back, left, right (design/art/walk-*.svg). */
const ROW: Record<Dir, number> = { 0: 1, 1: 3, 2: 0, 3: 2 };

/**
 * A 32 × 48 character anchored at its feet: 4 directions × 4 frames. While scraping it swings
 * the rake from its own sheet, the third frame landing as the hit completes (design/art/scrape-*.svg).
 */
export function drawPlayer(ctx: Ctx, px: number, py: number, face: Dir, onWater: boolean, moving: boolean, scrape: number, time: number, me: boolean, hat: string, slot: number) {
  if (onWater) {
    // A raft under the feet on water, rocking in two frames (design/art/raft.svg).
    if (!cell(ctx, 'raft', frameAt(time, 4, 2), 2, 48, 24, px - 24, py - 14)) rect(ctx, px - 19, py - 7, 38, 12, '#9c6b3a');
  } else {
    ctx.fillStyle = 'rgba(60,20,10,0.25)';
    ctx.beginPath();
    ctx.ellipse(px, py + 2, 11, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (me) {
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = hat;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(px, py + 2, 15, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const n = (slot % 4) + 1;
  let drawn = false;
  if (scrape >= 0) {
    // scrape is how far into the current hit, 0..1: raise, swing, land just as the hit completes, then lift.
    const f = (Math.floor(Math.min(0.999, scrape) * 4) + 3) % 4;
    drawn = cell(ctx, `scrape-${n}`, ROW[face] * 4 + f, 4, 32, 48, px - 16, py - 45);
  }
  if (!drawn) {
    const frame = moving ? frameAt(time, 8, 4) : 0;
    drawn = cell(ctx, `walk-${n}`, ROW[face] * 4 + frame, 4, 32, 48, px - 16, py - 45);
  }
  if (!drawn) {
    rect(ctx, px - 8, py - 26, 16, 24, '#4a78b5');
    rect(ctx, px - 8, py - 40, 16, 14, '#f2c79b');
    rect(ctx, px - 9, py - 46, 18, 8, hat);
  }
}

/** A salt doll (design/art/saltling.svg, 48 × 48, rows: stand, carry, rake, mixed, rest, sell), feet at (cx, footY). */
export function drawSaltling(ctx: Ctx, cx: number, footY: number, row: number, frame: number, flip: boolean): boolean {
  const sheet = art.saltling;
  if (!sheet) {
    rect(ctx, cx - 8, footY - 22, 16, 20, '#fdf2ec');
    rect(ctx, cx - 5, footY - 16, 3, 3, '#3a2b3a');
    rect(ctx, cx + 2, footY - 16, 3, 3, '#3a2b3a');
    return false;
  }
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(footY - 46));
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(sheet, (frame % 4) * 48, row * 48, 48, 48, -24, 0, 48, 48);
  ctx.restore();
  return true;
}

/** One frame of a rake mod's trigger (design/art/rake-pulse.svg, 64 × 64, rows: rush, crush, prism, echo), centred. */
export function drawPulse(ctx: Ctx, row: number, frame: number, cx: number, cy: number): boolean {
  return cell(ctx, 'rake-pulse', row * 4 + Math.min(3, frame), 4, 64, 64, cx - 32, cy - 32);
}

/**
 * A tile's hardness gauge (design/art/gauge.svg): the empty frame, then the full column over the share done.
 * Large on the tiles the rake reaches, small on others left part-way. (x, y) is the cell's top-left.
 */
export function drawGauge(ctx: Ctx, x: number, y: number, hardness: number, progress: number, small: boolean): boolean {
  const sheet = art.gauge;
  if (!sheet) return false;
  const row = (small ? 3 : 0) + Math.max(1, Math.min(3, hardness)) - 1;
  const inset = small ? 6 : 4;
  const pixels = Math.floor((small ? 18 : 24) * Math.min(1, Math.max(0, progress)));
  ctx.drawImage(sheet, 0, row * 32, 32, 32, Math.round(x), Math.round(y), 32, 32);
  if (pixels) ctx.drawImage(sheet, 32 + inset, row * 32, pixels, 32, Math.round(x) + inset, Math.round(y), pixels, 32);
  return true;
}

/** Salt lying on the ground (design/art/salt-loot.svg top row, four frames of 160 ms), centred. */
export function drawLoot(ctx: Ctx, cx: number, cy: number, time: number): boolean {
  return cell(ctx, 'salt-loot', frameAt(time, 1 / 0.16, 4), 4, 32, 32, cx - 16, cy - 16);
}
