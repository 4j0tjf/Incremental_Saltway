// 3/4 art. Canals, machines, the pier, salt crystals and characters use the pixel sheets in
// design/art (copied to public/art); the rest is still drawn with flat shapes (principle 5).
// Every object is drawn from its ground footprint plus a rise in pixels (principle 1).
import type { Item } from '../sim/data';
import { T, type Building, type Decor, type Dir } from '../sim/types';
import type { TileLook } from './look';

export const TILE = 32;
type Ctx = CanvasRenderingContext2D;
export type Icons = Record<string, HTMLImageElement>;

/** How far each kind rises above its footprint, in pixels. Machine sheets are 64 × 96: a 64 × 64 base and 32 above. */
export const RISE: Record<string, number> = {
  dock: 0, intake: 32, wheel: 32, press: 32, shipper: 32, buoy: 16, house: 46, tree: 44, crate: 14,
};

/** Pixel sheets, rasterised once on load. Drawing falls back to flat shapes until they arrive. */
export const art: Record<string, HTMLCanvasElement> = {};
export const ART_NAMES = ['canals', 'walk-1', 'walk-2', 'walk-3', 'walk-4', 'unit-pump', 'unit-wheel', 'unit-press', 'unit-dock', 'platform', 'bridge', 'crystals'];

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
  sea: '#0b6f99', seaHi: '#2a8db5',
  canal: '#00afa9', canalHi: '#76f3df', canalEdge: '#02868a',
  sand: ['#f6cd67', '#f4cb64', '#f7cf6a', '#f2c962'],
  grass: ['#86c25a', '#80bb54', '#8cc760', '#7ab550'],
  flat: '#ecd6ca', flatDark: '#dfc1b3',
  // Salt crust from the boards: pink-white, a shade darker per hardness step.
  saltTop: ['#fdf2ec', '#faede6', '#f5e5dc'],
  saltFront: ['#efd8cd', '#ead1c5', '#e3c7ba'],
  saltLine: '#f1ddd3',
  bank: { ground: '#d9a94e', grass: '#6e9e43', salt: '#ffd5bd', flat: '#e2c6b8' } as Record<string, string>,
  crack: '#5f9fd6',
};

const rect = (ctx: Ctx, x: number, y: number, w: number, h: number, fill: string) => {
  ctx.fillStyle = fill;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

export function drawTile(ctx: Ctx, l: TileLook, px: number, py: number, time: number) {
  switch (l.type) {
    case T.Sea: {
      rect(ctx, px, py, TILE, TILE, C.sea);
      const wave = Math.floor((time * 2 + px * 0.05 + py * 0.03) % 4);
      if (wave < 2) rect(ctx, px + 6 + wave * 8, py + 12 + l.variant * 3, 8, 2, C.seaHi);
      // The inner wall of the north bank shows because the camera looks from the south (3/4 view).
      if (l.northBank) {
        rect(ctx, px, py, TILE, 7, C.bank[l.northBank]);
        rect(ctx, px, py + 7, TILE, 2, 'rgba(0,0,0,0.18)');
      }
      break;
    }
    case T.Canal: {
      const sheet = art.canals;
      if (sheet) {
        // One of 16 tiles by the sides that meet land (design/art/canals.svg: N=1 E=2 S=4 W=8).
        ctx.drawImage(sheet, (l.closed % 4) * TILE, Math.floor(l.closed / 4) * TILE, TILE, TILE, px, py, TILE, TILE);
        // The sheet's north wall is salt; recolour it when another kind of bank stands there.
        if (l.northBank && l.northBank !== 'salt') {
          rect(ctx, px, py, TILE, 6, C.bank[l.northBank]);
          rect(ctx, px, py + 6, TILE, 2, 'rgba(0,0,0,0.25)');
        }
      } else {
        rect(ctx, px, py, TILE, TILE, C.canal);
        if (l.northBank) rect(ctx, px, py, TILE, 8, C.bank[l.northBank]);
      }
      const glint = Math.floor((time * 1.5 + px * 0.07 + py * 0.05) % 6);
      if (glint < 2) rect(ctx, px + 8 + glint * 8 + l.variant * 2, py + 14 + l.variant * 3, 6, 2, C.canalHi);
      break;
    }
    case T.Ground:
    case T.Spring: {
      rect(ctx, px, py, TILE, TILE, (l.grass ? C.grass : C.sand)[l.variant]);
      if (l.variant === 1) rect(ctx, px + 9, py + 20, 3, 3, l.grass ? '#9ad36b' : '#cfa863');
      if (l.type === T.Spring) {
        ctx.fillStyle = '#9aa3a6';
        ctx.beginPath();
        ctx.ellipse(px + 16, py + 16, 14, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7fdde4';
        ctx.beginPath();
        ctx.ellipse(px + 16, py + 17, 10, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        rect(ctx, px + 12, py + 12 + Math.floor(time * 3) % 3, 3, 2, '#e8fbff');
      }
      break;
    }
    case T.Flat: {
      // Scraped but dry: one step lower than the crust, so the salt to the north shows its inner wall.
      rect(ctx, px, py, TILE, TILE, C.flat);
      rect(ctx, px + 5 + l.variant * 4, py + 12, 6, 2, C.flatDark);
      rect(ctx, px + 18, py + 22 - l.variant, 7, 2, C.flatDark);
      if (l.northBank === 'salt') {
        rect(ctx, px, py, TILE, 6, C.bank.salt);
        rect(ctx, px, py + 6, TILE, 2, 'rgba(120,60,40,0.25)');
      }
      break;
    }
    case T.Salt: {
      // Raised crust: top face lifted 6 px, south face visible where nothing salt stands in front.
      const h = Math.max(0, Math.min(2, l.hardness - 1));
      rect(ctx, px, py - 6, TILE, TILE, C.saltTop[h]);
      if (l.topEdge) rect(ctx, px, py - 6, TILE, 2, '#fff8f4');
      if (l.frontFace) {
        rect(ctx, px, py + 26, TILE, 6, C.saltFront[h]);
        rect(ctx, px, py + 31, TILE, 1, 'rgba(120,60,40,0.18)');
      }
      // Faint polygon cracks of a dried salt pan, from one texture laid over the whole map.
      const tex = saltTexture();
      ctx.drawImage(tex, px % TEX, py % TEX, TILE, TILE, px, py - 6, TILE, TILE);
      if (h === 2) {
        rect(ctx, px + 20, py + 16, 6, 3, '#ead6cc');
        rect(ctx, px + 20, py + 16, 6, 1, '#dcc2b6');
      }
      if (l.crack) {
        // The blue crack runs from the tile centre to each neighbour it continues into.
        const cx = px + 16 + ((l.variant & 1) ? 2 : -2);
        const cy = py + 10 + ((l.variant & 2) ? 2 : -2);
        const ends = [[px + 16, py - 6], [px + 32, py + 10], [px + 16, py + 26], [px, py + 10]];
        const links = l.crackLinks || 0b1010;
        for (const [color, width] of [['#cfe3f2', 5], [C.crack, 2]] as const) {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.beginPath();
          ends.forEach(([ex, ey], i) => {
            if (!(links & (1 << i))) return;
            ctx.moveTo(cx, cy);
            ctx.lineTo((cx + ex) / 2 + (i % 2 ? 0 : 3), (cy + ey) / 2 + (i % 2 ? 3 : 0));
            ctx.lineTo(ex, ey);
          });
          ctx.stroke();
        }
      }
      if (l.damage > 0) {
        // Board 08: brown cracks spread from the centre with each hit.
        ctx.strokeStyle = '#a8664c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + 16, py + 10);
        ctx.lineTo(px + 10, py + 2);
        ctx.moveTo(px + 16, py + 10);
        ctx.lineTo(px + 25, py + 6);
        ctx.moveTo(px + 16, py + 10);
        ctx.lineTo(px + 15, py + 20);
        if (l.damage > 0.4) {
          ctx.moveTo(px + 15, py + 20);
          ctx.lineTo(px + 6, py + 24);
          ctx.moveTo(px + 15, py + 20);
          ctx.lineTo(px + 26, py + 23);
          ctx.moveTo(px + 10, py + 2);
          ctx.lineTo(px + 3, py + 8);
        }
        if (l.damage > 0.7) {
          ctx.moveTo(px + 25, py + 6);
          ctx.lineTo(px + 30, py + 14);
          ctx.moveTo(px + 6, py + 24);
          ctx.lineTo(px + 2, py + 18);
        }
        ctx.stroke();
      }
      break;
    }
  }
}

const TEX = 256;
let saltTex: HTMLCanvasElement | null = null;

/** A tileable 256 px texture of salt-pan cracks: a jittered lattice drawn in 2 px steps to match the 2× pixel art. */
function saltTexture(): HTMLCanvasElement {
  if (saltTex) return saltTex;
  const c = document.createElement('canvas');
  c.width = c.height = TEX;
  const g = c.getContext('2d')!;
  const N = 4;
  const cell = TEX / N;
  const jit = (i: number, j: number, a: number) => {
    const h = Math.sin((((i % N) + N) % N) * 12.9898 + (((j % N) + N) % N) * 78.233 + a * 37.719) * 43758.5453;
    return (h - Math.floor(h) - 0.5) * cell * 0.55;
  };
  const pt = (i: number, j: number): [number, number] => [i * cell + jit(i, j, 0), j * cell + jit(i, j, 1)];
  const line = (a: [number, number], b: [number, number]) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
    for (let t = 0; t <= n; t++) {
      const x = a[0] + ((b[0] - a[0]) * t) / n;
      const y = a[1] + ((b[1] - a[1]) * t) / n;
      // Draw each step at every wrap so the texture tiles without seams.
      for (const ox of [0, -TEX, TEX]) for (const oy of [0, -TEX, TEX]) g.fillRect(Math.round((x + ox) / 2) * 2, Math.round((y + oy) / 2) * 2, 2, 2);
    }
  };
  g.fillStyle = C.saltLine;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      line(pt(i, j), pt(i + 1, j));
      line(pt(i, j), pt(i, j + 1));
      // A shorter split inside some cells, as dried crust breaks unevenly.
      if ((i + j) % 2) line(pt(i, j), [(pt(i, j)[0] + pt(i + 1, j + 1)[0]) / 2, (pt(i, j)[1] + pt(i + 1, j + 1)[1]) / 2]);
    }
  }
  saltTex = c;
  return c;
}

/** A crystal cluster on hard crust, drawn after the ground so the next row's lifted top cannot cover it. */
export function drawCrystal(ctx: Ctx, px: number, py: number) {
  const c = art.crystals;
  if (c) ctx.drawImage(c, px - 2, py - 18);
}

const SHEET: Record<string, string> = { intake: 'unit-pump', wheel: 'unit-wheel', press: 'unit-press', shipper: 'unit-dock' };
const ICON: Record<string, string> = { intake: 'pump', wheel: 'gear', press: 'press', shipper: 'dock' };
const FALLBACK: Record<string, string> = { intake: '#4f7fc0', wheel: '#8b5e34', press: '#9aa5b1', shipper: '#b07a43' };

/** A machine on its wooden platform. flat=true in build mode: only the 2 × 2 base and an icon remain (board 10). */
export function drawBuilding(ctx: Ctx, b: Building, fx: number, fy: number, icons: Icons, time: number, flat: boolean) {
  if (b.kind === 'buoy') return drawBuoy(ctx, fx, fy, b.dir, flat);
  const sheet = art[SHEET[b.kind]];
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
  if (sheet) {
    // Working machines shake by a pixel; the wheel turns over by alternating a 1 px shift.
    const jig = b.busy && b.kind === 'press' ? Math.round(Math.sin(time * 20)) : 0;
    ctx.drawImage(sheet, fx, fy + fh - sheet.height + jig);
  } else {
    rect(ctx, fx, fy - RISE[b.kind], fw, fh, FALLBACK[b.kind]);
  }
  if (b.status === 'full' || b.status === 'blocked' || b.status === 'power') {
    const cx = fx + fw - 8;
    const cy = fy - RISE[b.kind] + 6;
    ctx.fillStyle = '#A64018';
    ctx.strokeStyle = '#482418';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    rect(ctx, cx - 1, cy - 5, 3, 6, '#FFE4A6');
    rect(ctx, cx - 1, cy + 3, 3, 2, '#FFE4A6');
  }
}

function drawBuoy(ctx: Ctx, fx: number, fy: number, dir: Dir, flat: boolean) {
  const cx = fx + 16;
  const base = fy + 24;
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(cx, base, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const top = flat ? base - 8 : base - RISE.buoy - 6;
  ctx.fillStyle = '#f4efe6';
  ctx.beginPath();
  ctx.moveTo(cx - 9, base);
  ctx.lineTo(cx, top);
  ctx.lineTo(cx + 9, base);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e2533b';
  ctx.beginPath();
  ctx.moveTo(cx - 6, base - (base - top) * 0.35);
  ctx.lineTo(cx - 3, base - (base - top) * 0.7);
  ctx.lineTo(cx + 3, base - (base - top) * 0.7);
  ctx.lineTo(cx + 6, base - (base - top) * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - 9, base);
  ctx.lineTo(cx, top);
  ctx.lineTo(cx + 9, base);
  ctx.closePath();
  ctx.stroke();
  drawArrow(ctx, fx, fy, dir, '#FFB647');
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

export function drawChevron(ctx: Ctx, fx: number, fy: number, dir: Dir, alpha: number) {
  const cx = fx + 16;
  const cy = fy + 16;
  const [ax, ay] = [[0, -1], [1, 0], [0, 1], [-1, 0]][dir];
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
  ctx.lineWidth = 2;
  for (const off of [-3, 4]) {
    const tx = cx + ax * off;
    const ty = cy + ay * off;
    ctx.beginPath();
    ctx.moveTo(tx - ax * 4 + ay * 4, ty - ay * 4 + ax * 4);
    ctx.lineTo(tx, ty);
    ctx.lineTo(tx - ax * 4 - ay * 4, ty - ay * 4 - ax * 4);
    ctx.stroke();
  }
}

export function drawItem(ctx: Ctx, item: Item, cx: number, cy: number) {
  if (item === 'salt') {
    rect(ctx, cx - 5, cy - 7, 10, 8, '#ffffff');
    rect(ctx, cx - 5, cy + 1, 10, 3, '#c9c3b5');
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 5.5, cy - 7.5, 11, 12);
  } else {
    rect(ctx, cx - 7, cy - 6, 14, 6, '#e48a5a');
    rect(ctx, cx - 7, cy, 14, 3, '#b4613a');
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 7.5, cy - 6.5, 15, 10);
  }
}

/** The pier at the dock: the board's wooden bridge, 64 × 120, centred on the 2 × 3 footprint. */
export function drawDock(ctx: Ctx, fx: number, fy: number, w: number, h: number) {
  const pier = art.bridge;
  if (pier) {
    ctx.drawImage(pier, fx + (w * TILE - pier.width) / 2, fy + (h * TILE - pier.height) / 2);
    return;
  }
  rect(ctx, fx - 4, fy, w * TILE + 4, h * TILE, '#a6763f');
  for (let i = 0; i < h * 4; i++) rect(ctx, fx - 4, fy + i * 8 + 7, w * TILE + 4, 1, '#7d5429');
}

export function decorRect(o: Decor, fx: number, fy: number): [number, number, number, number] {
  if (o.kind === 'tree') return [fx - 10, fy - 46, 52, 56];
  const rise = RISE[o.kind];
  return [fx, fy - rise, o.w * TILE, o.h * TILE + rise];
}

export function drawDecor(ctx: Ctx, o: Decor, fx: number, fy: number) {
  const fw = o.w * TILE;
  const fh = o.h * TILE;
  if (o.kind === 'tree') {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(fx + 16, fy + 26, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, fx + 12, fy + 4, 8, 22, '#7a4b2a');
    const green = o.variant ? '#3f9a4a' : '#4aa653';
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.arc(fx + 16, fy - 16, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(fx + 9, fy - 24, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2d6b34';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(fx + 16, fy - 16, 22, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  if (o.kind === 'crate') {
    rect(ctx, fx + 4, fy + 18 - RISE.crate, 24, RISE.crate + 10, '#b98a52');
    rect(ctx, fx + 4, fy + 18 - RISE.crate, 24, 8, '#d1a26a');
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(fx + 4.5, fy + 18.5 - RISE.crate, 23, RISE.crate + 9);
    return;
  }
  const rise = RISE.house;
  rect(ctx, fx, fy + fh - rise, fw, rise, '#ead8b5');
  for (let i = 0; i < o.w; i++) if (i !== 1) rect(ctx, fx + i * TILE + 9, fy + fh - rise + 12, 14, 12, '#7fb3d6');
  rect(ctx, fx + TILE + 8, fy + fh - 22, 16, 22, '#8a5a3c');
  rect(ctx, fx - 4, fy - rise, fw + 8, fh + 6, o.variant ? '#3e63ad' : '#c4563a');
  for (let i = 0; i < 4; i++) rect(ctx, fx - 4, fy - rise + 8 + i * 12, fw + 8, 2, 'rgba(0,0,0,0.15)');
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(fx - 3, fy - rise + 1, fw + 6, fh + rise - 2);
}

export const PLAYER_COLORS = ['#FFCC50', '#81D4FF', '#FF9585', '#AEEA82'];

export function playerRect(px: number, py: number): [number, number, number, number] {
  return [px - 18, py - 50, 36, 56];
}

/** Sheet row for each facing: the walk sheets run front, back, left, right (design/art/walk-*.svg). */
const ROW: Record<Dir, number> = { 0: 1, 1: 3, 2: 0, 3: 2 };

/** A 32 × 48 character anchored at its feet: 4 directions × 4 walking frames. */
export function drawPlayer(ctx: Ctx, px: number, py: number, face: Dir, onWater: boolean, moving: boolean, scraping: boolean, time: number, me: boolean, hat: string, slot: number) {
  ctx.fillStyle = 'rgba(60,20,10,0.25)';
  ctx.beginPath();
  ctx.ellipse(px, py + 2, 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  if (onWater) {
    rect(ctx, px - 19, py - 7, 38, 12, '#9c6b3a');
    rect(ctx, px - 19, py - 2, 38, 1, '#6e4823');
    rect(ctx, px - 19, py + 5, 38, 2, '#6e4823');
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
  const [ax, ay] = [[0, -1], [1, 0], [0, 1], [-1, 0]][face];
  // The rake only comes out while scraping, swinging into the target tile (board 08).
  const rake = () => {
    if (!scraping) return;
    const swing = Math.sin(time * 18) * 5;
    const hx = px + ax * 6 + ay * 6;
    const hy = py - 20 + ay * 2;
    const tx = px + ax * (22 + swing);
    const ty = py - 6 + ay * (12 + swing);
    ctx.strokeStyle = '#b8743a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.strokeStyle = '#7d8c99';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(tx - ay * 7 - ax * 2, ty - ax * 7);
    ctx.lineTo(tx + ay * 7 + ax * 2, ty + ax * 7);
    ctx.stroke();
  };
  if (face === 0) rake();
  const sheet = art[`walk-${(slot % 4) + 1}`];
  if (sheet) {
    const frame = moving ? Math.floor(time * 8) % 4 : 0;
    ctx.drawImage(sheet, frame * 32, ROW[face] * 48, 32, 48, px - 16, py - 45, 32, 48);
  } else {
    rect(ctx, px - 8, py - 26, 16, 24, '#4a78b5');
    rect(ctx, px - 8, py - 40, 16, 14, '#f2c79b');
    rect(ctx, px - 9, py - 46, 18, 8, hat);
  }
  if (face !== 0) rake();
}
