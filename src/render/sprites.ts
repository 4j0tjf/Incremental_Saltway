// Placeholder 3/4 art (principle 5): flat shapes only, to be replaced by the final tileset.
// Every object is drawn from its ground footprint plus a rise in pixels (principle 1).
import type { Item } from '../sim/data';
import { T, type Building, type Decor, type Dir } from '../sim/types';
import type { TileLook } from './look';

export const TILE = 32;
type Ctx = CanvasRenderingContext2D;
export type Icons = Record<string, HTMLImageElement>;

/** How far each kind rises above its footprint, in pixels. */
export const RISE: Record<string, number> = {
  dock: 0, intake: 30, wheel: 26, press: 34, shipper: 30, buoy: 16, house: 46, tree: 44, crate: 14,
};

const C = {
  ink: '#482418',
  sea: '#1b7f8c', seaHi: '#2c97a3',
  canal: '#33b3a8', canalHi: '#62d1c5', canalEdge: '#1e8a82',
  sand: ['#e3c27c', '#dfbd76', '#e6c681', '#dbb872'],
  grass: ['#86c25a', '#80bb54', '#8cc760', '#7ab550'],
  flat: '#c8ae7f', flatDark: '#b39869',
  saltTop: ['#f6f2e8', '#f1ebdf', '#e6decd'],
  saltFront: ['#d6ccb6', '#cfc4ad', '#c2b69d'],
  bank: { ground: '#b98a52', grass: '#6e9e43', salt: '#d8d0bd', flat: '#a58a5f' } as Record<string, string>,
  crack: '#5f9fd6',
};

const rect = (ctx: Ctx, x: number, y: number, w: number, h: number, fill: string) => {
  ctx.fillStyle = fill;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

export function drawTile(ctx: Ctx, l: TileLook, px: number, py: number, time: number) {
  switch (l.type) {
    case T.Sea:
    case T.Canal: {
      const sea = l.type === T.Sea;
      rect(ctx, px, py, TILE, TILE, sea ? C.sea : C.canal);
      const wave = Math.floor((time * 2 + px * 0.05 + py * 0.03) % 4);
      if (wave < 2) rect(ctx, px + 6 + wave * 8, py + 12 + l.variant * 3, 8, 2, sea ? C.seaHi : C.canalHi);
      // The inner wall of the north bank shows because the camera looks from the south (3/4 view).
      if (l.northBank) {
        rect(ctx, px, py, TILE, 7, C.bank[l.northBank]);
        rect(ctx, px, py + 7, TILE, 2, 'rgba(0,0,0,0.18)');
      }
      if (l.westEdge) rect(ctx, px, py, 2, TILE, C.canalEdge);
      if (l.eastEdge) rect(ctx, px + TILE - 2, py, 2, TILE, C.canalEdge);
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
      rect(ctx, px, py, TILE, TILE, C.flat);
      rect(ctx, px + 5 + l.variant * 4, py + 9, 6, 2, C.flatDark);
      rect(ctx, px + 18, py + 22 - l.variant, 7, 2, C.flatDark);
      break;
    }
    case T.Salt: {
      // Raised crust: top face lifted 6 px, south face visible where nothing salt stands in front.
      const h = Math.max(0, Math.min(2, l.hardness - 1));
      rect(ctx, px, py - 6, TILE, TILE, C.saltTop[h]);
      if (l.topEdge) rect(ctx, px, py - 6, TILE, 2, '#ffffff');
      if (l.frontFace) {
        rect(ctx, px, py + 26, TILE, 6, C.saltFront[h]);
        rect(ctx, px, py + 31, TILE, 1, 'rgba(0,0,0,0.15)');
      }
      if (l.variant === 2) rect(ctx, px + 20, py + 4, 4, 3, '#ffffff');
      if (h >= 1) rect(ctx, px + 7 + l.variant * 5, py + 15, 3, 2, '#ddd4c2');
      if (h === 2) {
        rect(ctx, px + 6, py + 4, 6, 4, '#c9bfa9');
        rect(ctx, px + 6, py + 4, 6, 1, '#b5aa92');
        rect(ctx, px + 19, py + 13, 5, 4, '#c9bfa9');
        rect(ctx, px + 19, py + 13, 5, 1, '#b5aa92');
      }
      if (l.crack) {
        ctx.strokeStyle = C.crack;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + 2, py + 12);
        ctx.lineTo(px + 11, py + 7);
        ctx.lineTo(px + 19, py + 14);
        ctx.lineTo(px + 30, py + 8);
        ctx.stroke();
      }
      if (l.damage > 0) {
        ctx.strokeStyle = '#8c7f66';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + 16, py + 2);
        ctx.lineTo(px + 12, py + 12);
        ctx.lineTo(px + 18, py + 18);
        if (l.damage > 0.5) ctx.lineTo(px + 10, py + 24);
        ctx.stroke();
      }
      break;
    }
  }
}

const LOOK: Record<string, { roof: string; front: string; icon: string }> = {
  intake: { roof: '#4f7fc0', front: '#345a8c', icon: 'pump' },
  wheel: { roof: '#8b5e34', front: '#6b4423', icon: 'gear' },
  press: { roof: '#9aa5b1', front: '#66737f', icon: 'press' },
  shipper: { roof: '#b07a43', front: '#7a5230', icon: 'dock' },
};

/** A building box: roof over the footprint lifted by rise, front face below it. flat=true for build mode. */
export function drawBuilding(ctx: Ctx, b: Building, fx: number, fy: number, icons: Icons, time: number, flat: boolean) {
  const fw = b.w * TILE;
  const fh = b.h * TILE;
  if (b.kind === 'buoy') return drawBuoy(ctx, fx, fy, b.dir, flat);
  const look = LOOK[b.kind];
  if (!look) return;
  const rise = flat ? 0 : RISE[b.kind];
  if (rise) {
    rect(ctx, fx, fy + fh - rise, fw, rise, look.front);
    rect(ctx, fx + fw / 2 - 6, fy + fh - 16, 12, 16, 'rgba(0,0,0,0.3)');
    if (b.kind === 'press') rect(ctx, fx, fy + fh - rise + 6, fw, 4, '#e08a3c');
    if (b.kind === 'wheel') {
      const cx = fx + fw - 10;
      const cy = fy + fh - rise / 2;
      ctx.strokeStyle = '#3b2412';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = time * 2 + (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(a) * 11, cy - Math.sin(a) * 11);
        ctx.lineTo(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11);
        ctx.stroke();
      }
    }
  }
  rect(ctx, fx, fy - rise, fw, fh, look.roof);
  rect(ctx, fx + 3, fy - rise + 3, fw - 6, 3, 'rgba(255,255,255,0.25)');
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(fx + 1, fy - rise + 1, fw - 2, fh + rise - 2);
  const img = icons[look.icon];
  if (img?.complete) ctx.drawImage(img, fx + fw / 2 - 16, fy - rise + fh / 2 - 16, 32, 32);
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

export function drawDock(ctx: Ctx, fx: number, fy: number, w: number, h: number) {
  rect(ctx, fx - 4, fy, w * TILE + 4, h * TILE, '#a6763f');
  for (let i = 0; i < h * 4; i++) rect(ctx, fx - 4, fy + i * 8 + 7, w * TILE + 4, 1, '#7d5429');
  for (const [px, py] of [[fx - 4, fy], [fx - 4, fy + h * TILE - 6], [fx + w * TILE - 6, fy], [fx + w * TILE - 6, fy + h * TILE - 6]]) {
    rect(ctx, px, py, 6, 6, '#5e3c1c');
  }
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

/** A 32×48 character anchored at its feet, with face and hat (3/4 view). */
export function drawPlayer(ctx: Ctx, px: number, py: number, face: Dir, onWater: boolean, moving: boolean, scraping: boolean, time: number, me: boolean, hat: string) {
  const bob = moving ? Math.round(Math.sin(time * 14)) : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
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
  const y = py + bob;
  // Rake, behind the body when facing north.
  const swing = scraping ? Math.sin(time * 18) * 4 : 0;
  const [ax, ay] = [[0, -1], [1, 0], [0, 1], [-1, 0]][face];
  const rake = () => {
    const hx = px + ax * 6;
    const hy = y - 18 + ay * 4;
    const tx = px + ax * (24 + swing);
    const ty = y - 8 + ay * (14 + swing);
    ctx.strokeStyle = '#7a4b2a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.strokeStyle = '#8a96a0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx - ay * 7, ty - ax * 7);
    ctx.lineTo(tx + ay * 7, ty + ax * 7);
    ctx.stroke();
  };
  if (face === 0) rake();
  rect(ctx, px - 7, y - 10, 5, 10, '#3a3a5a');
  rect(ctx, px + 2, y - 10, 5, 10, '#3a3a5a');
  rect(ctx, px - 9, y - 27, 18, 18, '#4a78b5');
  rect(ctx, px - 9, y - 27, 18, 4, '#5d8cc8');
  rect(ctx, px - 8, y - 40, 16, 14, '#f2c79b');
  if (face === 2) {
    rect(ctx, px - 5, y - 33, 3, 3, C.ink);
    rect(ctx, px + 2, y - 33, 3, 3, C.ink);
  } else if (face === 1) rect(ctx, px + 3, y - 33, 3, 3, C.ink);
  else if (face === 3) rect(ctx, px - 6, y - 33, 3, 3, C.ink);
  else rect(ctx, px - 8, y - 36, 16, 8, '#6b4a2a');
  // Hat: brim and crown in the player's colour.
  ctx.fillStyle = hat;
  ctx.beginPath();
  ctx.ellipse(px, y - 39, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  rect(ctx, px - 7, y - 48, 14, 9, hat);
  rect(ctx, px - 7, y - 42, 14, 2, 'rgba(0,0,0,0.25)');
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px - 7.5, y - 48.5, 15, 10);
  if (face !== 0) rake();
}
