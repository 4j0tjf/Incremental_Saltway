import { BUILD, HIT_TIME, ITEM_NAME, type BuildKind } from '../sim/data';
import { targetTile } from '../sim/step';
import { T, type Building, type Decor, type Dir, type Player, type World } from '../sim/types';
import { idx, isWaterType, traceSegment, type InteractTarget } from '../sim/world';
import { lookAt } from './look';
import {
  decorRect, drawArrow, drawBuilding, drawChevron, drawCrystal, drawDecor, drawDock, drawItem, drawPlayer, drawTile, playerRect, PLAYER_COLORS, RISE, TILE, type Icons,
} from './sprites';

export const VIEW_W = 1536;
export const VIEW_H = 864;

export interface BuildCursor {
  kind: BuildKind;
  x: number;
  y: number;
  dir: Dir;
  ok: boolean;
}

export interface ViewState {
  building: boolean;
  chart: boolean;
  /** Hints on the map (target corners, prompts) only while walking around. */
  play: boolean;
  cursor: BuildCursor | null;
  mark: { id: number; until: number } | null;
  interact: InteractTarget;
  me: number;
}

type Obj =
  | { k: 'b'; base: number; x: number; b: Building }
  | { k: 'd'; base: number; x: number; o: Decor }
  | { k: 'p'; base: number; x: number; p: Player; px: number; py: number };

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

const intersects = (a: number[], b: number[]) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  camX = 0;
  camY = 0;
  private bits: Bit[] = [];
  private pops: { x: number; y: number; text: string; life: number }[] = [];
  private lastTime = 0;

  constructor(canvas: HTMLCanvasElement, private icons: Icons) {
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
  }

  render(w: World, pos: { x: number; y: number }[], time: number, alpha: number, view: ViewState) {
    const { ctx } = this;
    const { s } = w;
    const me = pos[0];
    const focusX = view.cursor ? (view.cursor.x + 0.5) * TILE : me.x * TILE;
    const focusY = view.cursor ? (view.cursor.y + 0.5) * TILE : me.y * TILE;
    this.camX = Math.round(Math.max(0, Math.min(s.w * TILE - VIEW_W, focusX - VIEW_W / 2)));
    this.camY = Math.round(Math.max(0, Math.min(s.h * TILE - VIEW_H, focusY - VIEW_H / 2)));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1b7f8c';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.translate(-this.camX, -this.camY);

    const x0 = Math.max(0, Math.floor(this.camX / TILE));
    const x1 = Math.min(s.w - 1, Math.ceil((this.camX + VIEW_W) / TILE));
    const y0 = Math.max(0, Math.floor(this.camY / TILE));
    const y1 = Math.min(s.h - 1, Math.ceil((this.camY + VIEW_H) / TILE) + 1);

    // 1. Ground layer, north to south so raised salt overlaps the row behind it; crystals after it.
    const crystals: number[] = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const l = lookAt(s, x, y);
        drawTile(ctx, l, x * TILE, y * TILE, time);
        if (l.crystal) crystals.push(x, y);
      }
    }
    for (let i = 0; i < crystals.length; i += 2) drawCrystal(ctx, crystals[i] * TILE, crystals[i + 1] * TILE);

    // 2. Flat things: the dock, and in build mode every building lowered to the ground.
    for (const b of s.buildings) {
      if (b.kind === 'dock') {
        drawDock(ctx, b.x * TILE, b.y * TILE, b.w, b.h);
        // The place name gives way to the E prompt when the player is at the dock.
        if (view.interact?.b.id !== b.id) tag(ctx, (b.x + b.w / 2) * TILE, b.y * TILE - 16, '하역 부두', this.icons.box);
      } else if (view.building) drawBuilding(ctx, b, b.x * TILE, b.y * TILE, this.icons, time, true);
    }

    // 3. Cargo on the canals.
    this.drawFlows(w, alpha);

    // 4. Standing objects, sorted by the row their feet stand on (principle 2).
    const objs: Obj[] = [];
    if (!view.building) for (const b of s.buildings) if (b.kind !== 'dock') objs.push({ k: 'b', base: (b.y + b.h) * TILE, x: b.x, b });
    for (const o of s.decor) objs.push({ k: 'd', base: (o.y + o.h) * TILE, x: o.x, o });
    s.players.forEach((p, i) => objs.push({ k: 'p', base: pos[i].y * TILE, x: pos[i].x, p, px: pos[i].x * TILE, py: pos[i].y * TILE }));
    objs.sort((a, b) => a.base - b.base || a.x - b.x);

    const meObj = objs.find((o) => o.k === 'p' && o.p.id === view.me) as Extract<Obj, { k: 'p' }> | undefined;
    const meRect = meObj ? playerRect(meObj.px, meObj.py) : null;
    let behind = false;
    let passedMe = false;
    for (const o of objs) {
      if (o === meObj) passedMe = true;
      let fade = false;
      if (passedMe && meRect && o !== meObj && o.k !== 'p') {
        const r = o.k === 'b' ? [o.b.x * TILE, o.b.y * TILE - RISE[o.b.kind], o.b.w * TILE, o.b.h * TILE + RISE[o.b.kind]] : decorRect(o.o, o.o.x * TILE, o.o.y * TILE);
        // Something in front hides the character: make it see-through (GDD 24).
        if (intersects(r, meRect)) fade = behind = true;
      }
      ctx.globalAlpha = fade ? 0.45 : 1;
      if (o.k === 'b') drawBuilding(ctx, o.b, o.b.x * TILE, o.b.y * TILE, this.icons, time, false);
      else if (o.k === 'd') drawDecor(ctx, o.o, o.o.x * TILE, o.o.y * TILE);
      else this.drawPlayerObj(w, o, time, o.p.id === view.me);
      ctx.globalAlpha = 1;
    }
    if (behind && meObj) {
      // Silhouette of the character on top so it never disappears.
      ctx.globalAlpha = 0.35;
      this.drawPlayerObj(w, meObj, time, true);
      ctx.globalAlpha = 1;
    }

    // 5. Overlays.
    if (view.cursor) this.drawBuildPreview(w, view.cursor, x0, x1, y0, y1);
    else if (view.play) {
      this.drawTarget(w);
      if (view.interact) this.drawPrompt(view.interact);
    }
    if (view.mark && view.mark.until > time) this.drawMark(w, view.mark.id, time);
    this.drawBits(time);
    if (view.chart) this.drawChart(w, pos[0]);
  }

  /** Salt chips on a hit, more on a break, and a splash when the sea pours in (board 08). */
  burst(w: World, k: number, kind: 'hit' | 'break' | 'water') {
    const cx = (k % w.s.w) * TILE + 16;
    const cy = Math.floor(k / w.s.w) * TILE + 10;
    const n = kind === 'hit' ? 4 : kind === 'break' ? 9 : 16;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const sp = kind === 'water' ? 60 + Math.random() * 90 : 40 + Math.random() * 60;
      const water = kind === 'water';
      this.bits.push({
        x: cx + (Math.random() - 0.5) * 18, y: cy + (water ? 10 : 0), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0, max: water ? 0.7 : 0.45,
        color: water ? (i % 3 ? '#76f3df' : '#ffffff') : i % 2 ? '#ffffff' : '#f0d2c4',
        size: water ? 3 : 2 + (i % 2),
      });
    }
  }

  /** A green chip that floats up from a broken tile: "소금 +1" (channel.gif). */
  pop(w: World, k: number, text: string) {
    this.pops.push({ x: (k % w.s.w) * TILE + 16, y: Math.floor(k / w.s.w) * TILE - 4, text, life: 0 });
    if (this.pops.length > 6) this.pops.shift();
  }

  private drawBits(time: number) {
    const dt = Math.min(0.05, Math.max(0, time - this.lastTime));
    this.lastTime = time;
    const { ctx } = this;
    this.pops = this.pops.filter((p) => (p.life += dt) < 0.9);
    for (const p of this.pops) {
      ctx.globalAlpha = Math.min(1, (0.9 - p.life) / 0.3);
      chip(ctx, p.x + 24, p.y - p.life * 30, p.text, this.icons.salt);
    }
    ctx.globalAlpha = 1;
    this.bits = this.bits.filter((b) => (b.life += dt) < b.max);
    for (const b of this.bits) {
      b.vy += 420 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      ctx.globalAlpha = 1 - b.life / b.max;
      ctx.fillStyle = b.color;
      ctx.fillRect(Math.round(b.x), Math.round(b.y), b.size, b.size);
    }
    ctx.globalAlpha = 1;
  }

  /** Tab: the whole district on one sheet of paper, in screen space. */
  private drawChart(w: World, me: { x: number; y: number }) {
    const { ctx } = this;
    const { s } = w;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(13,40,46,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const z = Math.floor(Math.min(1180 / s.w, 600 / s.h));
    const mw = s.w * z;
    const mh = s.h * z;
    const ox = Math.round((VIEW_W - mw) / 2);
    const oy = Math.round((VIEW_H - mh) / 2) + 18;
    ctx.fillStyle = '#FFE4A6';
    ctx.fillRect(ox - 24, oy - 70, mw + 48, mh + 94);
    ctx.strokeStyle = '#482418';
    ctx.lineWidth = 4;
    ctx.strokeRect(ox - 22, oy - 68, mw + 44, mh + 90);
    const chart = this.icons.chart;
    if (chart?.complete) ctx.drawImage(chart, ox - 4, oy - 58, 30, 30);
    ctx.fillStyle = '#482418';
    ctx.font = 'bold 22px Galmuri11, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('흰부두 해도', ox + 34, oy - 43);
    let salt = 0;
    for (let k = 0; k < s.tile.length; k++) if (s.tile[k] === T.Salt) salt++;
    ctx.font = '14px Galmuri11, sans-serif';
    const info = `남은 소금층 ${salt.toLocaleString('ko-KR')}칸 · 걷어 낸 칸 ${s.stats.removed.toLocaleString('ko-KR')}`;
    ctx.fillText(info, ox + mw - ctx.measureText(info).width, oy - 43);
    const COLORS: Record<number, string> = { [T.Sea]: '#0b6f99', [T.Canal]: '#00afa9', [T.Flat]: '#dfc1b3', [T.Spring]: '#7fdde4' };
    const SALT = ['#fdf2ec', '#f4e2d8', '#e8cfc2'];
    for (let y = 0; y < s.h; y++) {
      for (let x = 0; x < s.w; x++) {
        const k = y * s.w + x;
        const t = s.tile[k];
        ctx.fillStyle = t === T.Salt ? SALT[Math.min(2, s.hard[k] - 1)] : t === T.Ground ? (y <= 5 ? '#86c25a' : '#f3ca63') : COLORS[t];
        ctx.fillRect(ox + x * z, oy + y * z, z, z);
        if (t === T.Salt && s.crack[k]) {
          ctx.fillStyle = '#5f9fd6';
          ctx.fillRect(ox + x * z + z / 2 - 1, oy + y * z + z / 2 - 1, 3, 3);
        }
      }
    }
    for (const b of s.buildings) {
      const bx = ox + b.x * z;
      const by = oy + b.y * z;
      if (b.kind === 'buoy') {
        drawMiniArrow(ctx, bx + z / 2, by + z / 2, b.dir, z);
        continue;
      }
      ctx.fillStyle = b.kind === 'dock' ? '#b9733a' : b.status === 'ok' ? '#22634B' : b.status === 'full' || b.status === 'blocked' || b.status === 'power' ? '#A64018' : '#7a5232';
      ctx.fillRect(bx, by, b.w * z, b.h * z);
      ctx.strokeStyle = '#482418';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 1, by + 1, b.w * z - 2, b.h * z - 2);
      const icon = this.icons[b.kind === 'dock' ? 'anchor' : ({ intake: 'pump', wheel: 'gear', press: 'press', shipper: 'dock' } as Record<string, string>)[b.kind]];
      const sz = Math.min(b.w, b.h) * z - 6;
      if (icon?.complete) ctx.drawImage(icon, bx + (b.w * z - sz) / 2, by + (b.h * z - sz) / 2, sz, sz);
    }
    const px = ox + me.x * z;
    const py = oy + me.y * z;
    ctx.fillStyle = PLAYER_COLORS[0];
    ctx.strokeStyle = '#482418';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    tag(ctx, px, py - 12, '나');
  }

  private drawPlayerObj(w: World, o: Extract<Obj, { k: 'p' }>, time: number, me: boolean) {
    const { s } = w;
    const tx = Math.floor(o.p.x);
    const ty = Math.floor(o.p.y);
    const k = idx(s, tx, ty);
    const onDock = w.d.occ[k] && w.d.byId.get(w.d.occ[k])?.kind === 'dock';
    const onWater = isWaterType(s.tile[k]) && !onDock;
    const slot = (o.p.id - 1) % 4;
    drawPlayer(this.ctx, Math.round(o.px), Math.round(o.py), o.p.face, onWater, !!(o.p.moveX || o.p.moveY), o.p.hitTile >= 0, time, me, PLAYER_COLORS[slot], slot);
  }

  private drawFlows(w: World, alpha: number) {
    const { ctx } = this;
    const { s } = w;
    for (const [id, seg] of w.d.segments) {
      const f = s.flows[id];
      for (let i = 1; i < seg.tiles.length; i++) {
        const k = seg.tiles[i];
        drawChevron(ctx, (k % s.w) * TILE, Math.floor(k / s.w) * TILE, seg.dir, 0.35);
      }
      const k0 = seg.tiles[0];
      const sx = (k0 % s.w) * TILE + 16;
      const sy = Math.floor(k0 / s.w) * TILE + 16;
      const end = seg.tiles.length - 0.5;
      const [ax, ay] = [[0, -1], [1, 0], [0, 1], [-1, 0]][seg.dir];
      for (const it of f.items) {
        const p = f.blocked ? it.pos : Math.min(end, it.pos + 0.4 * alpha);
        drawItem(ctx, it.item, sx + ax * p * TILE, sy + ay * p * TILE);
      }
      if (f.blocked) {
        const k = seg.tiles[seg.tiles.length - 1];
        drawCross(ctx, (k % s.w) * TILE + 16 + ax * 12, Math.floor(k / s.w) * TILE + 16 + ay * 12);
      }
    }
  }

  private drawTarget(w: World) {
    const { ctx } = this;
    const { s } = w;
    const p = s.players[0];
    const t = targetTile(w, p);
    if (!t) return;
    const k = idx(s, t.x, t.y);
    if (s.tile[k] !== T.Salt) return;
    const x = t.x * TILE;
    const y = t.y * TILE - 6;
    ctx.strokeStyle = '#FFB647';
    ctx.lineWidth = 3;
    const c = 9;
    for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + TILE, y, -1, 1], [x, y + TILE, 1, -1], [x + TILE, y + TILE, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * c);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * c, cy);
      ctx.stroke();
    }
    const hard = s.hard[k];
    const done = s.dmg[k] + (p.hitTile === k ? p.hitTimer / HIT_TIME : 0);
    if (done > 0) {
      ctx.fillStyle = '#482418';
      ctx.fillRect(x + 2, y - 8, TILE - 4, 6);
      ctx.fillStyle = '#FFB647';
      ctx.fillRect(x + 3, y - 7, (TILE - 6) * Math.min(1, done / hard), 4);
    } else if (p.hitTile < 0 && s.stats.removed < 30) {
      // First minutes only: say how scraping works next to the marked tile (board 02).
      // Up and to the right of the marked tile, clear of the character (board 02).
      label(ctx, x + TILE + 66, y + 2, 'F', '길게 눌러 긁기');
    }
  }

  private drawPrompt(t: NonNullable<InteractTarget>) {
    const b = t.b;
    const text = t.kind === 'dock' ? '하역·강화' : t.kind === 'take' ? `${ITEM_NAME[t.item]} ${t.count}개 받기` : `${ITEM_NAME[t.item]} ${t.count}개 넣기`;
    const cx = (b.x + b.w / 2) * TILE;
    const top = b.y * TILE - (RISE[b.kind] ?? 0) - 14;
    label(this.ctx, cx, top, 'E', text);
  }

  private drawBuildPreview(w: World, c: BuildCursor, x0: number, x1: number, y0: number, y1: number) {
    const { ctx } = this;
    const { s } = w;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = x0; x <= x1 + 1; x++) {
      ctx.moveTo(x * TILE + 0.5, y0 * TILE);
      ctx.lineTo(x * TILE + 0.5, (y1 + 1) * TILE);
    }
    for (let y = y0; y <= y1 + 1; y++) {
      ctx.moveTo(x0 * TILE, y * TILE + 0.5);
      ctx.lineTo((x1 + 1) * TILE, y * TILE + 0.5);
    }
    ctx.stroke();
    const def = BUILD[c.kind];
    if (c.kind === 'buoy' && s.tile[idx(s, c.x, c.y)] !== undefined && isWaterType(s.tile[idx(s, c.x, c.y)])) {
      const seg = traceSegment(w, c.x, c.y, c.dir, -1);
      for (let i = 1; i < seg.tiles.length; i++) {
        const k = seg.tiles[i];
        ctx.globalAlpha = 0.9;
        drawArrow(ctx, (k % s.w) * TILE, Math.floor(k / s.w) * TILE, c.dir, '#FFB647');
        ctx.globalAlpha = 1;
      }
      const last = seg.tiles[seg.tiles.length - 1];
      if (seg.target) {
        const t = w.d.byId.get(seg.target.id)!;
        ctx.strokeStyle = '#7CFFB2';
        ctx.lineWidth = 3;
        ctx.strokeRect(t.x * TILE + 1.5, t.y * TILE + 1.5, t.w * TILE - 3, t.h * TILE - 3);
      } else {
        const [ax, ay] = [[0, -1], [1, 0], [0, 1], [-1, 0]][c.dir];
        drawCross(ctx, (last % s.w) * TILE + 16 + ax * 12, Math.floor(last / s.w) * TILE + 16 + ay * 12);
      }
    }
    ctx.fillStyle = c.ok ? 'rgba(34,99,75,0.4)' : 'rgba(166,64,24,0.45)';
    ctx.fillRect(c.x * TILE, c.y * TILE, def.w * TILE, def.h * TILE);
    // Board 10: the footprint gets heavy corner brackets, green where it fits and red where it does not.
    corners(ctx, c.x * TILE, c.y * TILE, def.w * TILE, def.h * TILE, c.ok ? '#22634B' : '#A64018', 10);
    if (c.kind === 'buoy') {
      drawArrow(ctx, c.x * TILE, c.y * TILE, c.dir, '#ffffff');
      label(ctx, c.x * TILE + 16, c.y * TILE - 14, 'R', '방향 전환');
    }
    // An existing building under the cursor can be removed with X.
    const under = w.d.occ[idx(s, c.x, c.y)];
    const ub = under ? w.d.byId.get(under) : undefined;
    if (ub && ub.kind !== 'dock') {
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#A64018';
      ctx.lineWidth = 3;
      ctx.strokeRect(ub.x * TILE + 1.5, ub.y * TILE + 1.5, ub.w * TILE - 3, ub.h * TILE - 3);
      ctx.setLineDash([]);
    }
  }

  private drawMark(w: World, id: number, time: number) {
    const b = w.d.byId.get(id);
    if (!b) return;
    const { ctx } = this;
    const rise = RISE[b.kind] ?? 0;
    const r = [b.x * TILE - 4, b.y * TILE - rise - 4, b.w * TILE + 8, b.h * TILE + rise + 8];
    ctx.strokeStyle = '#FFB647';
    ctx.lineWidth = 3 + Math.round(Math.sin(time * 8) + 1);
    ctx.strokeRect(r[0], r[1], r[2], r[3]);
    // Off screen: an arrow at the edge points to it.
    const cx = r[0] + r[2] / 2;
    const cy = r[1] + r[3] / 2;
    const vx = this.camX;
    const vy = this.camY;
    if (cx >= vx && cx <= vx + VIEW_W && cy >= vy && cy <= vy + VIEW_H) return;
    const mx = vx + VIEW_W / 2;
    const my = vy + VIEW_H / 2;
    const a = Math.atan2(cy - my, cx - mx);
    const ex = Math.max(vx + 30, Math.min(vx + VIEW_W - 30, mx + Math.cos(a) * 2000));
    const ey = Math.max(vy + 70, Math.min(vy + VIEW_H - 90, my + Math.sin(a) * 2000));
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(a);
    ctx.fillStyle = '#FFB647';
    ctx.strokeStyle = '#482418';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -12);
    ctx.lineTo(-10, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function corners(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, len: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * 2, cy + dy * (len + 2));
    ctx.lineTo(cx + dx * 2, cy + dy * 2);
    ctx.lineTo(cx + dx * (len + 2), cy + dy * 2);
    ctx.stroke();
  }
}

function drawMiniArrow(ctx: CanvasRenderingContext2D, cx: number, cy: number, dir: Dir, z: number) {
  const [ax, ay] = [[0, -1], [1, 0], [0, 1], [-1, 0]][dir];
  const r = z / 2 - 1;
  ctx.fillStyle = '#FFB647';
  ctx.strokeStyle = '#482418';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx + ax * r, cy + ay * r);
  ctx.lineTo(cx - ax * r + ay * r * 0.8, cy - ay * r + ax * r * 0.8);
  ctx.lineTo(cx - ax * r - ay * r * 0.8, cy - ay * r - ax * r * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function chip(ctx: CanvasRenderingContext2D, cx: number, bottom: number, text: string, icon?: HTMLImageElement) {
  ctx.font = 'bold 14px Galmuri11, sans-serif';
  const w = Math.ceil(ctx.measureText(text).width) + 36;
  const h = 26;
  const x = Math.round(cx - w / 2);
  const y = Math.round(bottom - h);
  ctx.fillStyle = '#482418';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#22634B';
  ctx.fillRect(x, y, w, h);
  if (icon?.complete) ctx.drawImage(icon, x + 5, y + 4, 18, 18);
  ctx.fillStyle = '#FFE4A6';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 27, y + 13.5);
}

/** A small paper tag with optional icon, for place names such as the dock (board 02). */
export function tag(ctx: CanvasRenderingContext2D, cx: number, bottom: number, text: string, icon?: HTMLImageElement) {
  ctx.font = '13px Galmuri11, sans-serif';
  const pad = icon ? 30 : 10;
  const w = Math.ceil(ctx.measureText(text).width) + pad + 10;
  const h = 24;
  const x = Math.round(cx - w / 2);
  const y = Math.round(bottom - h);
  ctx.fillStyle = '#482418';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#b07a43';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  if (icon?.complete) ctx.drawImage(icon, x + 7, y + 4, 16, 16);
  ctx.fillStyle = '#FFE4A6';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + pad, y + 12.5);
}

function drawCross(ctx: CanvasRenderingContext2D, x: number, y: number) {
  for (const [color, width] of [['#ffffff', 7], ['#A64018', 4]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 7);
    ctx.lineTo(x + 7, y + 7);
    ctx.moveTo(x + 7, y - 7);
    ctx.lineTo(x - 7, y + 7);
    ctx.stroke();
  }
}

/** A paper label with a key chip, like the design boards. */
export function label(ctx: CanvasRenderingContext2D, cx: number, bottom: number, key: string, text: string) {
  ctx.font = '13px Galmuri11, sans-serif';
  const tw = Math.ceil(ctx.measureText(text).width);
  const w = tw + 40;
  const h = 26;
  const x = Math.round(cx - w / 2);
  const y = Math.round(bottom - h);
  ctx.fillStyle = '#FFE4A6';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#482418';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = '#482418';
  ctx.fillRect(x + 5, y + 5, 18, 16);
  ctx.fillStyle = '#FFE4A6';
  ctx.textBaseline = 'middle';
  ctx.fillText(key, x + 10, y + 13);
  ctx.fillStyle = '#482418';
  ctx.fillText(text, x + 30, y + 13);
}
