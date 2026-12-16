import { BUILD, ITEM_NAME, TICK, type BuildKind } from '../sim/data';
import { DOCK } from '../sim/map';
import { dockQuote, inSaleZone, MOD_LINES, protectedTile, ROLE_INFO, WORKER_LOAD, wornTier, type Area, type ModLine, type Worker } from '../sim/market';
import {
  active, BARREL_TIME, BUOY_GOAL, guidePath, isDone, ISLE, ISLE_H, ISLE_W, isleMission, isleWalkable, MARKED, markerOf, TEST_BUOY, WAREHOUSE,
  type MissionId, type PostTarget,
} from '../sim/post';
import { scrapeTargets, walkFor } from '../sim/step';
import { type Building, type Decor, type Dir, type Player, type World } from '../sim/types';
import { allDecor, hitTime, idx, isWaterType, traceSegment, type InteractTarget } from '../sim/world';
import { lookAt } from './look';
import {
  decorRect, drawArrow, drawBarrel, drawBell, drawBlocked, drawBuilding, drawCrystal, drawDecor, drawDock, drawFlowMark, drawFx, drawItem, drawPaperBoat, drawPin,
  drawGauge, drawLoot, drawPlace, drawPlayer, drawPulse, drawSaltling, drawTile, frameAt, playerRect, PLAYER_COLORS, RISE, TILE, type Icons,
} from './sprites';

export const VIEW_W = 1536;
export const VIEW_H = 864;
/** How far the camera may look past the north edge of the map, into the woods behind the village. */
const FOREST = 4 * TILE;

export interface BuildCursor {
  kind: BuildKind;
  x: number;
  y: number;
  dir: Dir;
  ok: boolean;
  /** Why it cannot stand here, shown over the footprint in place of the placement rule. */
  reason: string;
}

const DIR_WORD = ['북', '동', '남', '서'];

/** What each building needs under it, shown over the footprint (boards 13–17). */
export function placeRule(kind: BuildKind, dir: Dir): string {
  switch (kind) {
    case 'intake': return '염천을 덮는 2 × 2칸';
    case 'wheel': return '수로와 맞닿은 두 칸';
    case 'press': return '물길 옆 빈 땅 2 × 2칸';
    case 'buoy': return `물길 위 한 칸 · ${DIR_WORD[dir]}쪽`;
    case 'shipper': return '물길 옆 빈 땅 2 × 2칸';
  }
}

export interface ViewState {
  building: boolean;
  /** Hints on the map (target corners, prompts) only while walking around. */
  play: boolean;
  cursor: BuildCursor | null;
  mark: { id: number; until: number } | null;
  interact: InteractTarget;
  /** The post-office thing E would use, when it is nearer than any building (GDD 33, 34). */
  post: PostTarget | null;
  me: number;
  /** Name tags over each character, by player slot (board 23). */
  names: string[];
  /** Picking a work area (board 44): the cursor, the rectangle so far and what it holds. */
  area?: { cursor: { x: number; y: number }; rect: Area | null; info: { dig: number; guarded: number; wet: number[] } | null } | null;
}

type Obj =
  | { k: 'b'; base: number; x: number; b: Building }
  | { k: 'd'; base: number; x: number; o: Decor }
  | { k: 'p'; base: number; x: number; p: Player; px: number; py: number }
  | { k: 'w'; base: number; x: number; wk: Worker; px: number; py: number; flip: boolean };

/** A salt chip flying off a hit: one of the four 8 × 8 chips in design/art/fx.svg. */
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  chip: number;
}

/** A splash or dust cloud playing its four frames once at 8 fps. */
interface Puff {
  kind: 'splash' | 'dust';
  x: number;
  y: number;
  life: number;
}

/** 물때섬's painting in pixels of the 1536 × 864 view: the three salt pans, the gate mouths, the canal and two ponds (board 30). */
/** Salt pans in pixels as slanted outlines: [top-left x, top-right x, bottom-right x, bottom-left x, top y, bottom y]. */
const PANS = [
  [1074, 1232, 1222, 1030, 116, 190],
  [1282, 1424, 1394, 1228, 116, 190],
  [1125, 1305, 1262, 1100, 24, 86],
];
const MOUTHS = [[292, 338, 66, 64], [1018, 338, 94, 64], [1240, 338, 62, 64]];
const CANAL = [0, 384, 1536, 82];
const PONDS = [[0, 760, 240, 104], [1130, 560, 406, 304]];
/** The bridge's left and right edge in pixels: the tide tint leaves its planks alone. */
const BRIDGE = [704, 840];

const intersects = (a: number[], b: number[]) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  camX = 0;
  /** Share of the way to the next tick, for drawing between simulation steps. */
  private alpha = 0;
  camY = 0;
  private bits: Bit[] = [];
  private puffs: Puff[] = [];
  private pops: { x: number; y: number; text: string; life: number }[] = [];
  private lastTime = 0;
  /** Letter 02's paper boat sailing the new channel: the path in tiles and when it set off. */
  private boatRun: { path: [number, number][]; start: number } | null = null;
  private bellAt = -9;
  private isle = new Image();
  /** Workers' last two positions, for drawing between ticks, and which way each last walked. */
  private wkPos = new Map<number, { px: number; py: number; x: number; y: number; t: number; flip: boolean }>();
  /** Rake mod triggers playing their four frames (rake-pulse.svg), and coins over workers who just sold. */
  private pulses: { row: number; x: number; y: number; life: number }[] = [];
  private coins: { id: number; life: number }[] = [];

  constructor(canvas: HTMLCanvasElement, private icons: Icons) {
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
    this.isle.src = 'art/isle-tide.webp';
  }

  /** Letter 02 done: a paper boat runs the dug channel from pool to pool. */
  paperBoat(path: [number, number][], time: number) {
    this.boatRun = { path, start: time };
  }

  /** A rake mod fires at tile k: its pulse plays once (GDD 38). */
  rakeFx(w: World, line: ModLine, k: number) {
    this.pulses.push({ row: MOD_LINES.indexOf(line), x: (k % w.s.w) * TILE + 16, y: Math.floor(k / w.s.w) * TILE + 12, life: 0 });
    if (this.pulses.length > 12) this.pulses.shift();
  }

  /** A coin rises over a worker who just sold its load (board 45). */
  coin(_w: World, id: number) {
    this.coins.push({ id, life: 0 });
    if (this.coins.length > 20) this.coins.shift();
  }

  /** The bridge bell swings for a moment. */
  ring(time: number) {
    this.bellAt = time;
  }

  /** Rows above the map: the north strip's grass (and the sea beside it) with two staggered lines of trees. */
  private drawForest(s: World['s'], x0: number, x1: number, top: number, time: number) {
    const { ctx } = this;
    for (let y = top; y < 0; y++) {
      for (let x = x0; x <= x1; x++) {
        const l = lookAt(s, x, 0);
        l.variant = (x * 5 + y * 3) & 3;
        drawTile(ctx, l, x * TILE, y * TILE, time);
      }
    }
    for (const [row, start] of [[-3, 4], [-1, 3]] as const) {
      for (let x = start; x < s.w; x += 2) {
        if (x < x0 - 2 || x > x1 + 2) continue;
        const tree: Decor = { kind: 'tree', x, y: row, w: 1, h: 1, variant: (x * 37 + row * 11 + 99) % 5 === 0 ? 1 : 0 };
        drawDecor(ctx, tree, x * TILE, row * TILE, time);
      }
    }
  }

  render(w: World, pos: { x: number; y: number }[], time: number, alpha: number, view: ViewState) {
    const { ctx } = this;
    const { s } = w;
    const mine = s.players.findIndex((p) => p.id === view.me);
    if (s.players[mine]?.at === 'tide') {
      this.renderIsle(w, pos, time, view);
      return;
    }
    const me = pos[Math.max(0, mine)];
    const focus = view.cursor ?? view.area?.cursor;
    const focusX = focus ? (focus.x + 0.5) * TILE : me.x * TILE;
    const focusY = focus ? (focus.y + 0.5) * TILE : me.y * TILE;
    this.camX = Math.round(Math.max(0, Math.min(s.w * TILE - VIEW_W, focusX - VIEW_W / 2)));
    this.camY = Math.round(Math.max(-FOREST, Math.min(s.h * TILE - VIEW_H, focusY - VIEW_H / 2)));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1b7f8c';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.translate(-this.camX, -this.camY);

    const x0 = Math.max(0, Math.floor(this.camX / TILE));
    const x1 = Math.min(s.w - 1, Math.ceil((this.camX + VIEW_W) / TILE));
    const y0 = Math.max(0, Math.floor(this.camY / TILE));
    const y1 = Math.min(s.h - 1, Math.ceil((this.camY + VIEW_H) / TILE) + 1);

    // 0. Above the map: more of the village's grass and a line of trees, so the north strip clears the HUD (board 02).
    if (this.camY < 0) this.drawForest(s, x0, x1, Math.floor(this.camY / TILE), time);

    // 1. Ground layer; crystals after it so the next row cannot cover them.
    // Each salt tile keeps its own progress, so its crack stays as wide as it was left (board 08, GDD 9).
    const crystals: number[] = [];
    const partial: number[] = [];
    this.alpha = alpha;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const l = lookAt(s, x, y);
        drawTile(ctx, l, x * TILE, y * TILE, time);
        if (l.crystal) crystals.push(x, y);
        if (l.damage > 0) partial.push(y * s.w + x);
      }
    }
    for (let i = 0; i < crystals.length; i += 2) drawCrystal(ctx, crystals[i] * TILE, crystals[i + 1] * TILE);

    // 2. Flat things: the dock, and in build mode every building lowered to the ground.
    for (const b of s.buildings) {
      if (b.kind === 'dock') {
        drawDock(ctx, b.x * TILE, b.y * TILE, b.w, b.h);
        this.drawSaleZone(time);
      } else if (view.building) drawBuilding(ctx, b, b.x * TILE, b.y * TILE, this.icons, time, true);
    }

    // 3. Cargo on the canals, and salt that broke out beyond the absorb radius.
    this.drawFlows(w, alpha, time);
    this.drawDrops(w, time);
    this.drawLetters(w, time);
    if (view.area) this.drawAreaPick(w, view.area, time);
    else if (s.market.area && s.market.workers.some((o) => o.role === 'dig' || o.role === 'mixed')) this.drawArea(s.market.area, 0.55);

    // 4. Standing objects, sorted by the row their feet stand on (principle 2).
    const objs: Obj[] = [];
    if (!view.building) for (const b of s.buildings) if (b.kind !== 'dock') objs.push({ k: 'b', base: (b.y + b.h) * TILE, x: b.x, b });
    for (const o of allDecor(s)) objs.push({ k: 'd', base: (o.y + o.h) * TILE, x: o.x, o });
    s.players.forEach((p, i) => {
      if (p.at === 'main') objs.push({ k: 'p', base: pos[i].y * TILE, x: pos[i].x, p, px: pos[i].x * TILE, py: pos[i].y * TILE });
    });
    for (const wk of s.market.workers) {
      const q = this.workerAt(wk, s.time, alpha);
      // A few pixels apart by id, so a crowd heading for the same tile reads as a crowd, not one sprite.
      const dx = ((wk.id * 7) % 5 - 2) * 4;
      const dy = ((wk.id * 3) % 3 - 1) * 3;
      objs.push({ k: 'w', base: q.y * TILE + dy, x: q.x, wk, px: q.x * TILE + dx, py: q.y * TILE + dy, flip: q.flip });
    }
    objs.sort((a, b) => a.base - b.base || a.x - b.x);

    const meObj = objs.find((o) => o.k === 'p' && o.p.id === view.me) as Extract<Obj, { k: 'p' }> | undefined;
    const meRect = meObj ? playerRect(meObj.px, meObj.py) : null;
    let behind = false;
    let passedMe = false;
    for (const o of objs) {
      if (o === meObj) passedMe = true;
      let fade = false;
      if (passedMe && meRect && o !== meObj && o.k !== 'p' && o.k !== 'w') {
        const r = o.k === 'b' ? [o.b.x * TILE, o.b.y * TILE - RISE[o.b.kind], o.b.w * TILE, o.b.h * TILE + RISE[o.b.kind]] : decorRect(o.o, o.o.x * TILE, o.o.y * TILE);
        // Something in front hides the character: make it see-through (GDD 24).
        if (intersects(r, meRect)) fade = behind = true;
      }
      ctx.globalAlpha = fade ? 0.45 : 1;
      if (o.k === 'b') drawBuilding(ctx, o.b, o.b.x * TILE, o.b.y * TILE, this.icons, time, false);
      else if (o.k === 'd') drawDecor(ctx, o.o, o.o.x * TILE, o.o.y * TILE, time);
      else if (o.k === 'w') this.drawWorker(w, o, time);
      else this.drawPlayerObj(w, o, time, o.p.id === view.me);
      ctx.globalAlpha = 1;
    }
    if (behind && meObj) {
      // Silhouette of the character on top so it never disappears.
      ctx.globalAlpha = 0.35;
      this.drawPlayerObj(w, meObj, time, true);
      ctx.globalAlpha = 1;
    }

    // 5. Overlays: puffs, name tags, then hints.
    this.drawPuffs(time);
    if (isDone(s, 3)) this.drawGlow(WAREHOUSE.x * TILE + 48, WAREHOUSE.y * TILE + 30, time);
    if (!view.building) {
      s.players.forEach((p, i) => {
        if (p.at !== 'main') return;
        const slot = (p.id - 1) % 4;
        const name = view.names[slot];
        // The interaction prompt sits where my tag would be; the prompt wins.
        if (name && !(view.interact && p.id === view.me)) nameTag(ctx, pos[i].x * TILE, pos[i].y * TILE - 50, slot + 1, name, PLAYER_COLORS[slot]);
      });
    }
    if (view.cursor) this.drawBuildPreview(w, view.cursor, x0, x1, y0, y1);
    else if (view.play) {
      this.drawTarget(w, partial, view.me);
      this.drawMods(w, view.me, pos[Math.max(0, mine)], time);
      this.drawTracked(w, view.me, time);
      this.drawWorkerTag(w, pos[Math.max(0, mine)], alpha);
      const p = s.players[Math.max(0, mine)];
      if (view.post) this.drawPostPrompt(view.post);
      else if (p && p.at === 'main' && !inSaleZone(p) && this.saleHint(w, p, pos[Math.max(0, mine)])) { /* the sale hint stands in for the prompt */ }
      else if (view.interact) this.drawPrompt(view.interact);
    }
    this.drawPulses(time);
    if (view.mark && view.mark.until > time) this.drawMark(w, view.mark.id, time);
    this.drawBits(time);
  }

  /** Salt chips on a hit, more on a break, and a splash when the sea pours in (board 08). */
  burst(w: World, k: number, kind: 'hit' | 'break' | 'water') {
    const cx = (k % w.s.w) * TILE + 16;
    const cy = Math.floor(k / w.s.w) * TILE + 14;
    if (kind === 'water') {
      this.puffs.push({ kind: 'splash', x: cx, y: cy, life: 0 });
      return;
    }
    const n = kind === 'hit' ? 4 : 8;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const sp = 50 + Math.random() * 70;
      this.bits.push({ x: cx + (Math.random() - 0.5) * 16, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.5, chip: i % 4 });
    }
  }

  /** A dust cloud on every tile of a new building's footprint (design/art/fx.svg). */
  dust(b: Building) {
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) this.puffs.push({ kind: 'dust', x: x * TILE + 16, y: y * TILE + 18, life: 0 });
  }

  /** A green chip that floats up from a broken tile: "소금 +1" (channel.gif). */
  pop(w: World, k: number, text: string) {
    this.pops.push({ x: (k % w.s.w) * TILE + 16, y: Math.floor(k / w.s.w) * TILE - 4, text, life: 0 });
    if (this.pops.length > 6) this.pops.shift();
  }

  private drawPuffs(time: number) {
    const dt = Math.min(0.05, Math.max(0, time - this.lastTime));
    this.puffs = this.puffs.filter((p) => (p.life += dt) < 0.5);
    for (const p of this.puffs) drawFx(this.ctx, p.kind, Math.min(3, Math.floor(p.life * 8)), p.x, p.y);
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
      ctx.globalAlpha = Math.min(1, 2 * (1 - b.life / b.max));
      if (!drawFx(ctx, 'chip', b.chip, b.x, b.y)) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(b.x), Math.round(b.y), 3, 3);
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawPlayerObj(w: World, o: Extract<Obj, { k: 'p' }>, time: number, me: boolean) {
    const { s } = w;
    const tx = Math.floor(o.p.x);
    const ty = Math.floor(o.p.y);
    const k = idx(s, tx, ty);
    const onDock = w.d.occ[k] && w.d.byId.get(w.d.occ[k])?.kind === 'dock';
    const onWater = isWaterType(s.tile[k]) && !onDock;
    const slot = (o.p.id - 1) % 4;
    // The swing follows the centre tile's progress: the rake lands as each hit completes,
    // so a faster rake swings faster and a resumed tile picks up mid-swing (GDD 24).
    let scrape = -1;
    const targets = o.p.scraping && !o.p.stuck ? scrapeTargets(w, o.p) : [];
    if (targets.length) {
      const d = s.dmg[targets[0].k] + this.alpha * (TICK / hitTime(s));
      scrape = d - Math.floor(d);
    }
    drawPlayer(this.ctx, Math.round(o.px), Math.round(o.py), o.p.face, onWater, !!(o.p.moveX || o.p.moveY), scrape, time, me, PLAYER_COLORS[slot], slot);
  }

  private drawFlows(w: World, alpha: number, time: number) {
    const { ctx } = this;
    const { s } = w;
    for (const [id, seg] of w.d.segments) {
      const f = s.flows[id];
      // Chevrons every third tile, as on boards 05 and 13–17, so the flow reads without covering the water.
      for (let i = 1; i < seg.tiles.length; i += 3) {
        const k = seg.tiles[i];
        drawFlowMark(ctx, (k % s.w) * TILE, Math.floor(k / s.w) * TILE, seg.dir);
      }
      const k0 = seg.tiles[0];
      const sx = (k0 % s.w) * TILE + 16;
      const sy = Math.floor(k0 / s.w) * TILE + 18;
      const end = seg.tiles.length - 0.5;
      const [ax, ay] = DIRS[seg.dir];
      for (const it of f.items) {
        const p = f.blocked ? it.pos : Math.min(end, it.pos + 0.4 * alpha);
        drawItem(ctx, it.item, sx + ax * p * TILE, sy + ay * p * TILE, time);
      }
      if (f.blocked) {
        const k = seg.tiles[seg.tiles.length - 1];
        drawBlocked(ctx, (k % s.w) * TILE + 16 + ax * 8, Math.floor(k / s.w) * TILE + 16 + ay * 8, time);
      }
    }
  }

  /**
   * Corners on every tile the rake reaches, each with its own gauge; other started tiles keep a small bar
   * so a left-off tile is easy to find again (board 02, GDD 24 "채집 게이지 표시").
   */
  private drawTarget(w: World, partial: number[], me: number) {
    const { ctx } = this;
    const { s } = w;
    const p = s.players.find((o) => o.id === me) ?? s.players[0];
    const targets = scrapeTargets(w, p);
    const on = new Set(targets.map((t) => t.k));
    for (const k of partial) {
      if (on.has(k)) continue;
      const x = (k % s.w) * TILE;
      const y = Math.floor(k / s.w) * TILE;
      if (drawGauge(ctx, x, y - 20, s.hard[k], s.dmg[k] / s.hard[k], true)) continue;
      ctx.fillStyle = '#482418';
      ctx.fillRect(x + 6, y - 5, TILE - 12, 4);
      ctx.fillStyle = '#FFB647';
      ctx.fillRect(x + 7, y - 4, (TILE - 14) * Math.min(1, s.dmg[k] / s.hard[k]), 2);
    }
    for (const t of targets) {
      const x = t.x * TILE;
      const y = t.y * TILE;
      ctx.strokeStyle = '#FFB647';
      ctx.lineWidth = t.centre ? 3 : 2;
      const c = t.centre ? 9 : 7;
      for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + TILE, y, -1, 1], [x, y + TILE, 1, -1], [x + TILE, y + TILE, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + dy * c);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + dx * c, cy);
        ctx.stroke();
      }
      const done = s.dmg[t.k] / s.hard[t.k];
      if ((done > 0 || p.scraping) && drawGauge(ctx, x, y - 22, s.hard[t.k], done, false)) continue;
      if (done > 0 || p.scraping) {
        ctx.fillStyle = '#482418';
        ctx.fillRect(x + 2, y - 8, TILE - 4, 6);
        ctx.fillStyle = '#FFB647';
        ctx.fillRect(x + 3, y - 7, (TILE - 6) * Math.min(1, done), 4);
      }
    }
    const c = targets[0];
    if (!c || p.scraping) return;
    // Up and to the right of the centre tile (board 02): carry on where it was left, or how to start.
    if (s.dmg[c.k] > 0) label(ctx, c.x * TILE + TILE + 66, c.y * TILE - 8, 'F', '이어서 긁기');
    else if (s.stats.removed < 30) label(ctx, c.x * TILE + TILE + 66, c.y * TILE + 2, 'F', '길게 눌러 긁기');
  }

  /** Salt lying on a tile: up to three pieces, with a count when there are more (placeholder until the #7 sheet). */
  private drawDrops(w: World, time: number) {
    const { ctx } = this;
    for (const d of w.s.drops) {
      const cx = d.x * TILE + 16;
      const cy = d.y * TILE + 18;
      const n = Math.min(3, d.n);
      if (!drawLoot(ctx, cx, cy, time + (d.x + d.y) * 0.13)) for (let i = 0; i < n; i++) drawItem(ctx, 'salt', cx + (i - (n - 1) / 2) * 7, cy + (i % 2) * 3, time + i * 0.3);
      if (d.n > 3) {
        ctx.font = 'bold 11px Galmuri11, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#482418';
        ctx.fillText(`×${d.n}`, cx + 1, cy + 15);
        ctx.fillStyle = '#FFF4DA';
        ctx.fillText(`×${d.n}`, cx, cy + 14);
      }
    }
  }

  private drawPrompt(t: NonNullable<InteractTarget>) {
    const b = t.b;
    const text = t.kind === 'dock' ? '상점 열기' : t.kind === 'take' ? `${ITEM_NAME[t.item]} ${t.count}개 받기` : `${ITEM_NAME[t.item]} ${t.count}개 넣기`;
    const cx = (b.x + b.w / 2) * TILE;
    const top = b.y * TILE - (RISE[b.kind] ?? 0) - 14;
    label(this.ctx, cx, top, 'E', text, this.span());
  }

  /** The visible stretch of the map, less a margin, for labels that would run off its edge. */
  private span(): [number, number] {
    return [this.camX + 12, this.camX + VIEW_W - 12];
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
        const [ax, ay] = DIRS[c.dir];
        drawBlocked(ctx, (last % s.w) * TILE + 16 + ax * 8, Math.floor(last / s.w) * TILE + 16 + ay * 8, 0);
      }
    }
    // Boards 13–17: the footprint in green or red with corner brackets, the rule or the reason above it.
    drawPlace(ctx, c.x * TILE, c.y * TILE, def.w * TILE, def.h * TILE, c.ok);
    if (c.kind === 'buoy') drawArrow(ctx, c.x * TILE, c.y * TILE, c.dir, '#ffffff');
    tip(ctx, (c.x + def.w / 2) * TILE, c.y * TILE - (c.kind === 'buoy' ? 22 : 10), c.ok ? placeRule(c.kind, c.dir) : c.reason, !c.ok);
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

  /** The letters' things on the map: 02's marked tiles and paper boat, 03's barrels (GDD 33). */
  private drawLetters(w: World, time: number) {
    const { ctx } = this;
    const { s } = w;
    if (active(s, 2)) {
      // Dashed outline on each marked salt tile still to dig.
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#FFB647';
      ctx.lineWidth = 2;
      for (const [x, y] of MARKED) if (s.tile[idx(s, x, y)] === 2) ctx.strokeRect(x * TILE + 3, y * TILE + 3, TILE - 6, TILE - 6);
      ctx.setLineDash([]);
    }
    if (active(s, 3)) {
      // Barrels wait tied to the test buoy; facing the warehouse, the next one floats over.
      const bx = TEST_BUOY.x * TILE + 16;
      const by = TEST_BUOY.y * TILE + 20;
      const left = 2 - s.post.barrels;
      const going = s.post.buoy === BUOY_GOAL ? Math.min(1, s.post.barrelT / BARREL_TIME) : 0;
      for (let i = 0; i < left; i++) {
        const t = i === 0 ? going : 0;
        const x = bx + 14 + t * (WAREHOUSE.x * TILE - bx - 14) - i * 12;
        drawBarrel(ctx, x, by + 6 + Math.round(Math.sin(time * 3 + i) * 1.5));
      }
      if (s.post.buoy !== BUOY_GOAL) drawBlocked(ctx, bx + 2, by - 34, time);
    }
    if (this.boatRun) {
      const { path, start } = this.boatRun;
      const t = (time - start) / 0.4; // tiles travelled
      if (t >= path.length - 1) this.boatRun = null;
      else {
        const i = Math.max(0, Math.floor(t));
        const f = Math.max(0, t - i);
        const [ax, ay] = path[i];
        const [bx2, by2] = path[i + 1];
        drawPaperBoat(ctx, (ax + (bx2 - ax) * f) * TILE + 16, (ay + (by2 - ay) * f) * TILE + 18, time);
      }
    }
  }

  /** The warehouse lit after letter 03: a warm glow at its window. */
  private drawGlow(cx: number, cy: number, time: number) {
    const { ctx } = this;
    const r = 26 + Math.sin(time * 2) * 2;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, 'rgba(255,214,120,0.75)');
    g.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  /** The tracked mission's marker, and with the 길잡이 on, the walk there in dots (GDD 35). */
  private drawTracked(w: World, me: number, time: number) {
    const { ctx } = this;
    const { s } = w;
    const p = s.players.find((o) => o.id === me);
    if (!p) return;
    const id = (p.at === 'tide' ? isleMission(s) : p.track) as MissionId | null;
    if (!id) return;
    const m = markerOf(s, id);
    if (!m || m.at !== p.at) return;
    if (s.post.gear.includes('guide')) {
      const path = p.at === 'tide' ? guidePath(p, m, isleWalkable, ISLE_W, ISLE_H) : guidePath(p, m, walkFor(w, p), s.w, s.h);
      if (path) {
        for (let i = 1; i < path.length; i++) {
          const [x, y] = path[i];
          const on = (((Math.floor(time * 6) - i) % 4) + 4) % 4 === 0;
          ctx.fillStyle = '#482418';
          ctx.fillRect(x * TILE + 12, y * TILE + 12, 8, 8);
          ctx.fillStyle = on ? '#fff4da' : '#44d3cb';
          ctx.fillRect(x * TILE + 13, y * TILE + 13, 6, 6);
        }
      }
    }
    drawPin(ctx, (m.x + m.w / 2) * TILE, m.y * TILE - (p.at === 'tide' ? 34 : 20), time);
  }

  /**
   * The dock's 2 × 3 sale zone (GDD 37, board 38): a gold dashed edge and a row of coins on the planks,
   * with its name on a tag above.
   */
  private drawSaleZone(time: number) {
    const { ctx } = this;
    const x = DOCK.x * TILE;
    const y = DOCK.y * TILE;
    const w = DOCK.w * TILE;
    const h = DOCK.h * TILE;
    ctx.fillStyle = 'rgba(255,214,90,0.13)';
    ctx.fillRect(x, y, w, h);
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -Math.floor(time * 8) % 10;
    ctx.strokeStyle = '#ffd35a';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    const coin = this.icons.coin;
    for (let i = 0; i < DOCK.w; i++) {
      if (coin?.complete) ctx.drawImage(coin, x + i * TILE + 6, y + 6, 20, 20);
    }
    // Under the planks, so the E prompt and the walk-in hint above the dock never cover it.
    tag(ctx, x + w / 2, y + h + 30, `판매 구역 ${DOCK.w} × ${DOCK.h}`, this.icons.coin, this.span());
  }

  /** Close to the zone with something to sell: what walking in would pay (GDD 37). Returns whether it drew. */
  private saleHint(w: World, p: Player, at: { x: number; y: number }): boolean {
    const d = Math.hypot(Math.max(DOCK.x - at.x, 0, at.x - DOCK.x - DOCK.w), Math.max(DOCK.y - at.y, 0, at.y - DOCK.y - DOCK.h));
    if (d > 4) return false;
    const q = dockQuote(w.s, p);
    if (!q.amount && !q.give) return false;
    const text = q.amount ? `안으로 들어가면 자동 판매 · 예상 +${q.amount.toLocaleString('ko-KR')}원` : `안으로 들어가면 벽돌 ${q.give}장 납품`;
    tip(this.ctx, (DOCK.x + DOCK.w / 2) * TILE + 60, DOCK.y * TILE - 34, text, false, this.span());
    return true;
  }

  /** Where a worker is drawn: between its last two simulated positions, facing the way it last walked. */
  private workerAt(wk: Worker, t: number, alpha: number) {
    let q = this.wkPos.get(wk.id);
    if (!q) {
      q = { px: wk.x, py: wk.y, x: wk.x, y: wk.y, t, flip: false };
      this.wkPos.set(wk.id, q);
    }
    if (q.t !== t) {
      q.px = q.x;
      q.py = q.y;
      if (Math.abs(wk.x - q.x) > 0.01) q.flip = wk.x < q.x;
      q.x = wk.x;
      q.y = wk.y;
      q.t = t;
    }
    return { x: q.px + (q.x - q.px) * alpha, y: q.py + (q.y - q.py) * alpha, flip: q.flip };
  }

  /** Board 45: carrying, raking, resting or holding up a coin, by what the worker is doing. */
  private drawWorker(w: World, o: Extract<Obj, { k: 'w' }>, time: number) {
    const { s } = w;
    const wk = o.wk;
    const sold = s.time - wk.soldAt < 0.8;
    const digging = wk.task === 'dig' && !wk.path.length;
    const moving = wk.path.length > 0;
    const row = sold ? 5 : wk.role === 'idle' ? 4 : digging ? 2 : wk.load > 0 ? 1 : moving ? (wk.role === 'mixed' ? 3 : 1) : 0;
    const frame = moving || digging || sold ? frameAt(time + wk.id * 0.17, 8, 4) : frameAt(time + wk.id * 0.31, 2, 4);
    drawSaltling(this.ctx, o.px, o.py + 6, row, frame, o.flip);
  }

  /** The nearest worker within three tiles tells its role and load (board 45). */
  private drawWorkerTag(w: World, me: { x: number; y: number }, alpha: number) {
    const { s } = w;
    let best: Worker | null = null;
    let bd = 3;
    for (const wk of s.market.workers) {
      const d = Math.hypot(wk.x - me.x, wk.y - me.y);
      if (d < bd) {
        bd = d;
        best = wk;
      }
    }
    if (!best) return;
    const q = this.workerAt(best, s.time, alpha);
    const text = best.role === 'idle' ? '대기' : best.task === 'dig' ? `${ROLE_INFO[best.role].name} · 경도 ${s.hard[best.goal] ?? 1}` : `${ROLE_INFO[best.role].name} · ${best.load} / ${WORKER_LOAD}`;
    tag(this.ctx, q.x * TILE, q.y * TILE - 46, text);
  }

  /** The chosen work area during play: a faint dashed outline (GDD 37). */
  private drawArea(a: Area, alpha: number) {
    const { ctx } = this;
    ctx.globalAlpha = alpha;
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = '#2f8a5c';
    ctx.lineWidth = 2;
    ctx.strokeRect(a.x * TILE + 1, a.y * TILE + 1, a.w * TILE - 2, a.h * TILE - 2);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  /**
   * Board 44: the rectangle in green over the salt the workers will take, × on tiles they skip,
   * waves where the sea will come in, and the cursor in orange.
   */
  private drawAreaPick(w: World, v: NonNullable<ViewState['area']>, time: number) {
    const { ctx } = this;
    const { s } = w;
    const a = v.rect;
    if (a) {
      const wet = new Set(v.info?.wet ?? []);
      for (let y = a.y; y < a.y + a.h; y++) {
        for (let x = a.x; x < a.x + a.w; x++) {
          const k = idx(s, x, y);
          const px = x * TILE;
          const py = y * TILE;
          ctx.fillStyle = 'rgba(40,150,100,0.32)';
          ctx.fillRect(px, py, TILE, TILE);
          ctx.strokeStyle = 'rgba(30,90,60,0.35)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
          if (s.tile[k] === 2 && protectedTile(s, x, y)) {
            ctx.fillStyle = '#482418';
            ctx.beginPath();
            ctx.arc(px + 16, py + 16, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#f0e0c0';
            ctx.beginPath();
            ctx.arc(px + 16, py + 16, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#a64018';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(px + 11, py + 11);
            ctx.lineTo(px + 21, py + 21);
            ctx.moveTo(px + 21, py + 11);
            ctx.lineTo(px + 11, py + 21);
            ctx.stroke();
          } else if (wet.has(k)) {
            // Chevrons where the canal will run once dug.
            const o = Math.floor(time * 6) % 3;
            ctx.strokeStyle = '#1f9fb0';
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (const dx of [8, 15]) {
              ctx.moveTo(px + dx + o, py + 10);
              ctx.lineTo(px + dx + 5 + o, py + 16);
              ctx.lineTo(px + dx + o, py + 22);
            }
            ctx.stroke();
          }
        }
      }
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = '#1e6b47';
      ctx.lineWidth = 3;
      ctx.strokeRect(a.x * TILE + 1.5, a.y * TILE + 1.5, a.w * TILE - 3, a.h * TILE - 3);
      ctx.setLineDash([]);
    }
    const c = v.cursor;
    ctx.fillStyle = 'rgba(255,214,120,0.35)';
    ctx.fillRect(c.x * TILE, c.y * TILE, TILE, TILE);
    ctx.strokeStyle = '#c0601c';
    ctx.lineWidth = 3;
    ctx.strokeRect(c.x * TILE + 1.5, c.y * TILE + 1.5, TILE - 3, TILE - 3);
  }

  /**
   * The worn rake line's marks by the character (GDD 38): 연타's stacks as a row of cogs, 물살 in blue,
   * 파쇄's stored force as gold dots at the rake's end, and 메아리's rings on the tiles the next echo will reach.
   */
  private drawMods(w: World, me: number, at: { x: number; y: number }, time: number) {
    const { ctx } = this;
    const { s } = w;
    const p = s.players.find((o) => o.id === me);
    if (!p || !p.mod || p.at !== 'main') return;
    const r = p.rake;
    const cx = Math.round(at.x * TILE);
    const top = Math.round(at.y * TILE) - 58;
    if (p.mod === 'rush' && (r.stacks > 0 || r.surge > 0)) {
      const max = wornTier(s, p, 'rush') >= 2 ? 10 : 5;
      const x0 = cx - max * 4;
      ctx.fillStyle = '#482418';
      ctx.fillRect(x0 - 2, top - 2, max * 8 + 2, 10);
      for (let i = 0; i < max; i++) {
        const on = r.surge > 0 || i < r.stacks;
        ctx.fillStyle = r.surge > 0 ? (frameAt(time + i * 0.05, 10, 2) ? '#7fe3f0' : '#2bb6c8') : on ? '#ffb647' : '#7d4526';
        ctx.fillRect(x0 + i * 8, top, 6, 6);
      }
    }
    if (p.mod === 'crush' && (r.carry > 0 || r.power)) {
      const fx = cx + [0, 18, 0, -18][p.face];
      const fy = top + 30 + [-10, 8, 22, 8][p.face];
      const dots = Math.min(2, Math.ceil(r.carry - 1e-6)) + (r.power ? 1 : 0);
      for (let i = 0; i < dots; i++) {
        ctx.fillStyle = '#482418';
        ctx.fillRect(fx - 7 + i * 8, fy - 1, 7, 7);
        ctx.fillStyle = frameAt(time, 4, 2) ? '#ffe37a' : '#ffc23a';
        ctx.fillRect(fx - 6 + i * 8, fy, 5, 5);
      }
    }
    if (p.mod === 'echo' && !p.narrow) {
      const tier = wornTier(s, p, 'echo');
      const every = tier >= 3 ? 2 : 4;
      if (r.count.echo % every !== every - 1) return;
      const targets = scrapeTargets(w, p);
      const c = targets[0];
      if (!c) return;
      const hit = new Set(targets.map((t) => t.k));
      const near: { k: number; x: number; y: number; left: number }[] = [];
      for (let y = c.y - 2; y <= c.y + 2; y++) {
        for (let x = c.x - 2; x <= c.x + 2; x++) {
          if (x < 0 || y < 0 || x >= s.w || y >= s.h || Math.hypot(x - c.x, y - c.y) > 2) continue;
          const k = idx(s, x, y);
          if (hit.has(k) || s.tile[k] !== 2 || s.dmg[k] <= 0 || protectedTile(s, x, y)) continue;
          near.push({ k, x, y, left: s.hard[k] - s.dmg[k] });
        }
      }
      near.sort((a, b) => a.left - b.left || a.y - b.y || a.x - b.x);
      ctx.strokeStyle = '#c79bff';
      ctx.lineWidth = 2;
      for (const t of near.slice(0, tier >= 2 ? 3 : 1)) {
        ctx.beginPath();
        ctx.ellipse(t.x * TILE + 16, t.y * TILE + 20, 11 + frameAt(time, 6, 2), 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  private drawPulses(time: number) {
    const dt = Math.min(0.05, Math.max(0, time - this.lastTime));
    this.pulses = this.pulses.filter((p) => (p.life += dt) < 0.36);
    for (const p of this.pulses) drawPulse(this.ctx, p.row, Math.floor(p.life / 0.09), p.x, p.y);
    this.coins = this.coins.filter((c) => (c.life += dt) < 0.8);
    for (const c of this.coins) {
      const q = this.wkPos.get(c.id);
      const coin = this.icons.coin;
      if (!q || !coin?.complete) continue;
      this.ctx.globalAlpha = Math.min(1, (0.8 - c.life) / 0.3);
      this.ctx.drawImage(coin, q.x * TILE - 10, q.y * TILE - 58 - c.life * 20, 20, 20);
      this.ctx.globalAlpha = 1;
    }
  }

  private drawPostPrompt(t: PostTarget) {
    const lift = t.kind === 'workbench' ? 52 : t.kind === 'mailbox' ? 30 : 22;
    let bottom = t.y * TILE - lift;
    // Too close to the top HUD band: hang the label under the target instead.
    if (bottom - this.camY < 140) bottom = (t.y + t.h) * TILE + 34;
    label(this.ctx, (t.x + t.w / 2) * TILE, bottom, 'E', t.text, [this.camX + 12, this.camX + VIEW_W - 12]);
  }

  /**
   * 물때섬 (board 30): the island painting fills the view; tide, pans, gate mouths and ponds are drawn over it,
   * then the bell, the boat stand, the paper boat and whoever is on the island.
   */
  private renderIsle(w: World, pos: { x: number; y: number }[], time: number, view: ViewState) {
    const { ctx } = this;
    const { s } = w;
    const i = s.post.isle;
    this.camX = this.camY = 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#5fb38b';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (this.isle.complete && this.isle.naturalWidth) ctx.drawImage(this.isle, 0, 0, VIEW_W, VIEW_H);
    // Low tide darkens the canal and bares a soft band of mud along both banks; high tide brightens it.
    // The bridge planks stay as painted.
    const [cx, cy, cw, ch] = CANAL;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx, cy, BRIDGE[0] - cx, ch);
    ctx.rect(BRIDGE[1], cy, cx + cw - BRIDGE[1], ch);
    ctx.clip();
    const g = ctx.createLinearGradient(0, cy, 0, cy + ch);
    if (i.tide === 'low') {
      g.addColorStop(0, 'rgba(150,112,72,0.6)');
      g.addColorStop(0.22, 'rgba(16,48,58,0.12)');
      g.addColorStop(0.78, 'rgba(16,48,58,0.12)');
      g.addColorStop(1, 'rgba(150,112,72,0.6)');
    } else {
      g.addColorStop(0, 'rgba(200,255,250,0)');
      g.addColorStop(0.5, 'rgba(200,255,250,0.16)');
      g.addColorStop(1, 'rgba(200,255,250,0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(cx, cy, cw, ch);
    ctx.restore();
    PANS.forEach(([tl, tr, br, bl, top, bot], n) => {
      ctx.beginPath();
      ctx.moveTo(tl, top);
      ctx.lineTo(tr, top);
      ctx.lineTo(br, bot);
      ctx.lineTo(bl, bot);
      ctx.closePath();
      const mx = (tl + tr + br + bl) / 4;
      const my = (top + bot) / 2;
      if (i.pans[n]) {
        ctx.fillStyle = 'rgba(150,226,255,0.22)';
        ctx.fill();
        if (frameAt(time + n, 2, 2)) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(mx - 30, my - 8, 4, 4);
          ctx.fillRect(mx + 34, my + 10, 3, 3);
        }
      } else {
        // A dry pan: the painted brine is dulled to clay with a few hairline cracks.
        ctx.fillStyle = 'rgba(204,166,118,0.55)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(110,70,40,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const k of [-0.25, 0, 0.25]) {
          const x = mx + (tr - tl) * k;
          ctx.moveTo(x + 6, top + 10);
          ctx.lineTo(x - 6, my);
          ctx.lineTo(x - 14, bot - 10);
        }
        ctx.stroke();
      }
      tagChip(ctx, mx, my + 13, `염전 ${n + 1}`, i.pans[n] ? 'green' : 'paper');
    });
    MOUTHS.forEach(([x, y, mw, mh], n) => {
      if (i.gates[n]) {
        // Open: the painted water runs, with a moving foam line.
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(x + 4, y + ((time * 60 + n * 20) % mh), mw - 8, 3);
      } else {
        // Shut: the wooden gate board is down.
        ctx.fillStyle = '#482418';
        ctx.fillRect(x, y, mw, mh);
        ctx.fillStyle = '#9c6b3a';
        ctx.fillRect(x + 3, y + 3, mw - 6, mh - 6);
        ctx.fillStyle = '#7a4f2a';
        for (let k = y + 14; k < y + mh - 4; k += 14) ctx.fillRect(x + 3, k, mw - 6, 3);
      }
      const g = ISLE.gates[n];
      tagChip(ctx, (g.x + g.w / 2) * TILE, g.y * TILE - 6, i.gates[n] ? `${n + 1} 열림` : `${n + 1}`, i.gates[n] ? 'green' : 'paper');
    });
    // The rock pools only show how full they are while letter 27 needs them.
    if (isleMission(s) === 27) {
      PONDS.forEach(([x, y, pw, ph], n) => {
        const dry = 1 - i.ponds[n];
        if (dry > 0) {
          const r = Math.max(pw, ph) / 2;
          const g = ctx.createRadialGradient(x + pw / 2, y + ph / 2, r * 0.3, x + pw / 2, y + ph / 2, r);
          g.addColorStop(0, `rgba(150,112,72,${(0.6 * dry).toFixed(2)})`);
          g.addColorStop(1, 'rgba(150,112,72,0)');
          ctx.fillStyle = g;
          ctx.fillRect(x, y, pw, ph);
        }
        tagChip(ctx, x + pw / 2, y + 34, `${n ? '동쪽' : '서쪽'} 못 ${Math.round(i.ponds[n] * 100)}%`, i.ponds[n] >= 1 ? 'green' : 'paper');
      });
    }
    const bell = ISLE.bell;
    drawBell(ctx, bell.x * TILE + 10, (bell.y + 1) * TILE + 4, time - this.bellAt);
    if (isleMission(s) === 26 && i.boat < 0) {
      const st = ISLE.stand;
      ctx.fillStyle = '#482418';
      ctx.fillRect(st.x * TILE + 2, st.y * TILE + 10, 28, 20);
      ctx.fillStyle = '#b98a52';
      ctx.fillRect(st.x * TILE + 4, st.y * TILE + 12, 24, 16);
      drawPaperBoat(ctx, st.x * TILE + 16, st.y * TILE + 8, time);
    }
    if (i.boat >= 0) drawPaperBoat(ctx, i.boat * TILE + 16, ISLE.canalY * TILE + 10, time);
    // Characters stand a size up to match the painting's scale.
    s.players.forEach((p, k) => {
      if (p.at !== 'tide') return;
      const slot = (p.id - 1) % 4;
      ctx.save();
      ctx.translate(Math.round(pos[k].x * TILE), Math.round(pos[k].y * TILE));
      ctx.scale(1.5, 1.5);
      drawPlayer(ctx, 0, 0, p.face, false, !!(p.moveX || p.moveY), -1, time, p.id === view.me, PLAYER_COLORS[slot], slot);
      ctx.restore();
    });
    if (view.play) {
      this.drawTracked(w, view.me, time);
      if (view.post) label(ctx, (view.post.x + view.post.w / 2) * TILE, view.post.y * TILE - 34, 'E', view.post.text);
    }
    this.drawBits(time);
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
export function tag(ctx: CanvasRenderingContext2D, cx: number, bottom: number, text: string, icon?: HTMLImageElement, span?: [number, number]) {
  ctx.font = '13px Galmuri11, sans-serif';
  const pad = icon ? 30 : 10;
  const w = Math.ceil(ctx.measureText(text).width) + pad + 10;
  const h = 24;
  const x = Math.round(span ? Math.max(span[0], Math.min(span[1] - w, cx - w / 2)) : cx - w / 2);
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

/** A character's slot number and name over its head: dark tag, number on the hat colour (boards 20, 23). */
function nameTag(ctx: CanvasRenderingContext2D, cx: number, bottom: number, num: number, name: string, color: string) {
  ctx.font = '14px Galmuri11, sans-serif';
  const tw = Math.ceil(ctx.measureText(name).width);
  const w = tw + 40;
  const h = 26;
  const x = Math.round(cx - w / 2);
  const y = Math.round(bottom - h);
  ctx.fillStyle = '#482418';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#b07a43';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  ctx.fillStyle = color;
  ctx.fillRect(x + 5, y + 5, 18, 16);
  ctx.fillStyle = '#482418';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 13px Galmuri11, sans-serif';
  ctx.fillText(String(num), x + 10, y + 13.5);
  ctx.font = '14px Galmuri11, sans-serif';
  ctx.fillStyle = '#FFE4A6';
  ctx.fillText(name, x + 30, y + 13.5);
  // A small pointer down to the head.
  ctx.fillStyle = '#482418';
  ctx.beginPath();
  ctx.moveTo(cx - 5, y + h);
  ctx.lineTo(cx + 5, y + h);
  ctx.lineTo(cx, y + h + 5);
  ctx.closePath();
  ctx.fill();
}

/** The placement tooltip over the build footprint: dark paper with a pointer, red text when it cannot stand there. */
function tip(ctx: CanvasRenderingContext2D, cx: number, bottom: number, text: string, bad: boolean, span?: [number, number]) {
  if (!text) return;
  ctx.font = '14px Galmuri11, sans-serif';
  const w = Math.ceil(ctx.measureText(text).width) + 28;
  const h = 30;
  const x = Math.round(span ? Math.max(span[0], Math.min(span[1] - w, cx - w / 2)) : cx - w / 2);
  const y = Math.round(bottom - h - 6);
  ctx.fillStyle = '#482418';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = bad ? '#7d2b12' : '#5a3423';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#b07a43';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  ctx.fillStyle = '#482418';
  const px = Math.max(x + 12, Math.min(x + w - 12, cx));
  ctx.beginPath();
  ctx.moveTo(px - 7, y + h + 2);
  ctx.lineTo(px + 7, y + h + 2);
  ctx.lineTo(px, y + h + 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFE4A6';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 14, y + h / 2 + 1);
}

/** A paper label with a key chip, like the design boards. `span` keeps it between two x positions. */
export function label(ctx: CanvasRenderingContext2D, cx: number, bottom: number, key: string, text: string, span?: [number, number]) {
  ctx.font = '13px Galmuri11, sans-serif';
  const tw = Math.ceil(ctx.measureText(text).width);
  const w = tw + 40;
  const h = 26;
  const x = Math.round(span ? Math.max(span[0], Math.min(span[1] - w, cx - w / 2)) : cx - w / 2);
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

/** A small tag on the island: dark green when something is open or filled, paper when not (board 30). */
function tagChip(ctx: CanvasRenderingContext2D, cx: number, bottom: number, text: string, kind: 'green' | 'paper') {
  ctx.font = 'bold 14px Galmuri11, sans-serif';
  const w = Math.ceil(ctx.measureText(text).width) + 18;
  const h = 26;
  const x = Math.round(cx - w / 2);
  const y = Math.round(bottom - h);
  ctx.fillStyle = '#482418';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = kind === 'green' ? '#22634B' : '#FFE4A6';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = kind === 'green' ? '#FFE4A6' : '#482418';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 9, y + 13.5);
}
