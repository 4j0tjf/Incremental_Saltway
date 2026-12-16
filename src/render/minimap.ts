// Board 12: the whole district on one sheet, for the Tab sea chart.
import { T, type World } from '../sim/types';
import { idx } from '../sim/world';
import { art, PLAYER_COLORS } from './sprites';
import type { Icons } from './sprites';

/** Tile colours of the chart legend: salt, cleared flats, islands and paths, canals, sea, village grass. */
export const CHART = { salt: '#fdf2ec', flat: '#e3a66f', sand: '#f3cb69', canal: '#00afa9', sea: '#0b6f99', grass: '#8cc35e' };
/** Where the next district's water gate stands, at the east edge (GDD 17). */
export const GATE = { x: 61, y: 20 };

const MACHINE_ICON: Record<string, string> = { intake: 'pump', wheel: 'gear', press: 'press', shipper: 'dock', dock: 'anchor' };

function box(g: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  g.fillStyle = '#482418';
  g.fillRect(cx - size / 2 - 2, cy - size / 2 - 2, size + 4, size + 4);
  g.fillStyle = '#fff1c5';
  g.fillRect(cx - size / 2, cy - size / 2, size, size);
}

export function drawMinimap(c: HTMLCanvasElement, w: World, players: { x: number; y: number }[], icons: Icons) {
  const { s } = w;
  const z = Math.floor(Math.min(c.width / s.w, c.height / s.h));
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, c.width, c.height);
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const k = idx(s, x, y);
      const t = s.tile[k];
      let col: string = CHART.salt;
      if (t === T.Sea) col = CHART.sea;
      else if (t === T.Canal) col = CHART.canal;
      else if (t === T.Flat) col = CHART.flat;
      else if (t === T.Ground || t === T.Spring) col = y <= 3 ? CHART.grass : CHART.sand;
      else if (t === T.Salt && (x + y) % 2 && s.hard[k] > 1) col = '#f5e6de';
      g.fillStyle = col;
      g.fillRect(x * z, y * z, z, z);
    }
  }
  // Houses, then machines in small paper boxes, then the gate flag and the crew on top.
  for (const o of s.decor) {
    if (o.kind !== 'house') continue;
    const sheet = art[`house-${o.w >= 4 ? '' : 'small-'}${o.variant ? 'blue' : 'red'}`];
    const cx = (o.x + o.w / 2) * z;
    const cy = (o.y + o.h / 2) * z;
    box(g, cx, cy, 30);
    if (sheet) g.drawImage(sheet, cx - 13, cy - 12, 26, Math.round((26 * sheet.height) / sheet.width));
  }
  for (const b of s.buildings) {
    const icon = icons[MACHINE_ICON[b.kind]];
    if (!icon) continue;
    const cx = (b.x + b.w / 2) * z;
    const cy = (b.y + b.h / 2) * z;
    box(g, cx, cy, 30);
    if (icon.complete) g.drawImage(icon, cx - 12, cy - 12, 24, 24);
    if (b.status === 'full' || b.status === 'blocked' || b.status === 'power') {
      g.fillStyle = '#A64018';
      g.fillRect(cx + 9, cy - 17, 8, 8);
    }
  }
  const flag = icons.flag;
  box(g, (GATE.x + 0.5) * z, (GATE.y + 0.5) * z, 32);
  if (flag?.complete) g.drawImage(flag, (GATE.x + 0.5) * z - 13, (GATE.y + 0.5) * z - 13, 26, 26);
  players.forEach((p, i) => {
    const cx = p.x * z;
    const cy = p.y * z;
    g.fillStyle = PLAYER_COLORS[i % 4];
    g.strokeStyle = '#482418';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cx, cy, 15, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#482418';
    g.font = 'bold 17px Galmuri11, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(i + 1), cx, cy + 1);
    g.textAlign = 'start';
  });
}

/** A short place name for where a crew member stands, for the chart's crew list. */
export function placeLabel(w: World, x: number, y: number): string {
  const { s } = w;
  const near = (kind: string, r: number) => s.buildings.some((b) => b.kind === kind && x > b.x - r && x < b.x + b.w + r && y > b.y - r && y < b.y + b.h + r);
  if (near('dock', 2.5)) return '부두';
  if (near('intake', 2) || springNear(w, x, y)) return '염천';
  if (near('press', 2)) return '압축소';
  if (y < 6) return '마을';
  const t = s.tile[idx(s, Math.floor(x), Math.floor(y))];
  if (t === T.Canal || t === T.Sea) return '수로';
  return '염전';
}

function springNear(w: World, x: number, y: number) {
  const { s } = w;
  for (let j = Math.floor(y) - 2; j <= Math.floor(y) + 2; j++) {
    for (let i = Math.floor(x) - 2; i <= Math.floor(x) + 2; i++) {
      if (i >= 0 && j >= 0 && i < s.w && j < s.h && s.tile[idx(s, i, j)] === T.Spring) return true;
    }
  }
  return false;
}
