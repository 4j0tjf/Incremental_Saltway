import {
  absorbRadius, BASE_SPEED, BUILD, FLOW_GAP, FLOW_INTERVAL, FLOW_SPEED, GOAL_BRICKS, GOAL_REMOVE, INTAKE_CAP, INTAKE_TIME,
  PRESS_OUT_CAP, PRESS_TIME, PRICE, reachOf, scrapeWidth, SHIP_TIME, TICK, UPGRADES, upgradeCost, upgradeLock, yieldPerTile,
  type BuildKind, type Item, type UpgradeKey,
} from './data';
import { before as ledgerBefore, movesMoney, record as ledgerRecord } from './ledger';
import { START } from './map';
import {
  buyMod, buySale, clearArea, clearSecond, earn, equipMod, hire, inSaleZone, prismBonus, protectedTile, rakeClock, rushHit, salesTick, setArea, shiftRole,
  workersTick, wornTier, type Area, type ModLine, type Role,
} from './market';
import { equip, isleWalkable, postInteract, postTick, sail, speedOf, track, type GearKey } from './post';
import { DX, DY, T, type Building, type Dir, type GameEvent, type Player, type Segment, type World } from './types';
import {
  accepts, bucketOf, buildingAt, canPlace, capacity, emptyInv, findInteract, freshHist, hitTime, idx, inBounds, invTotal, isWaterType, newPlayer, outlets, rebuild,
} from './world';

/** Every change to the world arrives as a command, so co-op can feed the same queue later (GDD 26). */
export type Command =
  | { t: 'input'; pid: number; mx: number; my: number; scrape: boolean }
  | { t: 'interact'; pid: number }
  | { t: 'build'; pid: number; kind: BuildKind; x: number; y: number; dir: Dir }
  | { t: 'demolish'; pid: number; x: number; y: number }
  | { t: 'buy'; pid: number; key: UpgradeKey }
  | { t: 'width'; pid: number }
  /** Post office (GDD 33–36): follow a mission, E on a letter or a device, sail, change gear. */
  | { t: 'track'; pid: number; id: number }
  | { t: 'post'; pid: number }
  | { t: 'sail'; pid: number; to: 'main' | 'tide' }
  | { t: 'equip'; pid: number; key: GearKey }
  /** Field shop (GDD 37, 38): periodic sale, workers, rake mods. */
  | { t: 'saleBuy'; pid: number }
  | { t: 'saleToggle'; pid: number }
  | { t: 'saleKeep'; pid: number; n: number }
  | { t: 'hire'; pid: number; count: number }
  | { t: 'role'; pid: number; role: Role; delta: 1 | -1 }
  | { t: 'area'; pid: number; area: Area }
  | { t: 'areaAuto'; pid: number }
  | { t: 'modBuy'; pid: number; line: ModLine }
  | { t: 'modEquip'; pid: number; line: ModLine }
  /** Co-op: the host seats a newcomer inside the ordered queue. Never accepted from the network. */
  | { t: 'seat'; pid: number };

const FOOT_W = 0.3; // half width of the feet box
const FOOT_H = 0.2; // half height of the feet box

function player(w: World, pid: number): Player | undefined {
  return w.s.players.find((p) => p.id === pid);
}

export function walkable(w: World, x: number, y: number): boolean {
  const { s } = w;
  if (!inBounds(s, x, y)) return false;
  const k = idx(s, x, y);
  const t = s.tile[k];
  if (t === T.Salt || t === T.Spring) return false;
  if (w.d.decorBlock[k]) return false;
  const id = w.d.occ[k];
  if (id) {
    const b = w.d.byId.get(id)!;
    return b.kind === 'dock' || b.kind === 'buoy';
  }
  return true;
}

/** Walkable where this player is: the harbour, or the island's paths and bridge. */
export function walkFor(w: World, p: Player): (x: number, y: number) => boolean {
  return p.at === 'tide' ? isleWalkable : (x, y) => walkable(w, x, y);
}

function boxFree(walk: (x: number, y: number) => boolean, x: number, y: number): boolean {
  const x0 = Math.floor(x - FOOT_W);
  const x1 = Math.floor(x + FOOT_W);
  const y0 = Math.floor(y - FOOT_H);
  const y1 = Math.floor(y + FOOT_H);
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) if (!walk(i, j)) return false;
  return true;
}

/** The tile straight in front of the player's tile, or null at the map edge. */
export function targetTile(w: World, p: Player): { x: number; y: number } | null {
  const x = Math.floor(p.x) + DX[p.face];
  const y = Math.floor(p.y) + DY[p.face];
  return inBounds(w.s, x, y) ? { x, y } : null;
}

export interface ScrapeTarget {
  x: number;
  y: number;
  k: number;
  /** The tile the width is centred on. */
  centre: boolean;
}

/**
 * Every salt tile the rake reaches right now (GDD 11): the nearest salt tile ahead within reach,
 * then the tiles beside it across the facing, up to the scrape width. Buildings and solid scenery
 * stop the search; water, flat ground and gaps beside the centre are skipped. Centre first.
 */
export function scrapeTargets(w: World, p: Player): ScrapeTarget[] {
  const { s } = w;
  if (p.at !== 'main') return [];
  const fx = Math.floor(p.x);
  const fy = Math.floor(p.y);
  const dx = DX[p.face];
  const dy = DY[p.face];
  let cx = -1;
  let cy = -1;
  for (let i = 1; i <= reachOf(s.upgrades); i++) {
    const x = fx + dx * i;
    const y = fy + dy * i;
    if (!inBounds(s, x, y)) break;
    const k = idx(s, x, y);
    if (s.tile[k] === T.Salt) {
      cx = x;
      cy = y;
      break;
    }
    if (w.d.occ[k] || w.d.decorBlock[k]) break;
  }
  if (cx < 0) return [];
  const out: ScrapeTarget[] = [{ x: cx, y: cy, k: idx(s, cx, cy), centre: true }];
  const half = (scrapeWidth(s.upgrades, p.narrow) - 1) / 2;
  for (let o = 1; o <= half; o++) {
    for (const sign of [-1, 1]) {
      // Facing north or south widens along x, facing east or west along y.
      const x = cx + (dy ? sign * o : 0);
      const y = cy + (dx ? sign * o : 0);
      if (inBounds(s, x, y) && s.tile[idx(s, x, y)] === T.Salt) out.push({ x, y, k: idx(s, x, y), centre: false });
    }
  }
  return out;
}

/** Seconds of scraping one tile still needs at this player's current speed (GDD 9). */
export function timeLeft(w: World, k: number, p?: Player): number {
  const { s } = w;
  return Math.max(0, s.hard[k] - s.dmg[k]) * hitTime(s, p);
}

function apply(w: World, c: Command) {
  if (c.t === 'seat') {
    if (!player(w, c.pid)) w.s.players.push(newPlayer(c.pid, w.s.players.length));
    return;
  }
  const p = player(w, c.pid);
  if (!p) return;
  const { s } = w;
  switch (c.t) {
    case 'input': {
      p.moveX = Math.sign(c.mx);
      p.moveY = Math.sign(c.my);
      p.scraping = c.scrape;
      break;
    }
    case 'interact': {
      const t = findInteract(w, p);
      if (!t || t.kind === 'dock') break;
      if (t.kind === 'take') {
        t.b.out[t.item] -= t.count;
        p.inv[t.item] += t.count;
        w.events.push({ type: 'take', item: t.item, count: t.count });
      } else {
        t.b.inp[t.item] += t.count;
        p.inv[t.item] -= t.count;
        w.events.push({ type: 'deposit', item: t.item, count: t.count });
      }
      break;
    }
    case 'build': {
      const r = canPlace(w, c.kind, c.x, c.y);
      if (!r.ok) {
        w.events.push({ type: 'error', text: r.reason });
        break;
      }
      const def = BUILD[c.kind];
      s.money -= r.cost;
      const id = s.nextId++;
      s.buildings.push({
        id, kind: c.kind, x: c.x, y: c.y, w: def.w, h: def.h, dir: c.dir,
        inp: emptyInv(), out: emptyInv(), prog: 0, busy: false, status: 'idle', paid: r.cost, ...freshHist(w.s.time),
      });
      rebuild(w);
      w.events.push({ type: 'built', kind: c.kind, id });
      break;
    }
    case 'demolish': {
      const b = buildingAt(w, c.x, c.y);
      if (!b || b.kind === 'dock') break;
      // Full refund, stock to the recovery box (GDD 12).
      s.money += b.paid;
      for (const item of ['salt', 'brick'] as Item[]) s.recovery[item] += b.inp[item] + b.out[item];
      s.buildings = s.buildings.filter((o) => o !== b);
      rebuild(w);
      w.events.push({ type: 'demolished', refund: b.paid });
      break;
    }
    case 'buy': {
      const level = s.upgrades[c.key];
      if (level >= UPGRADES[c.key].max) break;
      const lock = upgradeLock(s.upgrades, c.key);
      if (lock) {
        w.events.push({ type: 'error', text: `${lock}.` });
        break;
      }
      const cost = upgradeCost(c.key, level);
      if (s.money < cost) {
        w.events.push({ type: 'error', text: `자금이 ${cost - s.money}원 모자라요.` });
        break;
      }
      s.money -= cost;
      s.upgrades[c.key] = level + 1;
      w.events.push({ type: 'bought', key: c.key, level: level + 1 });
      break;
    }
    case 'width': {
      if (!s.upgrades.range) {
        w.events.push({ type: 'error', text: '채집 범위를 사면 V로 폭을 바꿀 수 있어요.' });
        break;
      }
      p.narrow = !p.narrow;
      w.events.push({ type: 'width', narrow: p.narrow, width: scrapeWidth(s.upgrades, p.narrow) });
      break;
    }
    case 'track':
      track(p, c.id);
      break;
    case 'post':
      postInteract(w, p);
      break;
    case 'sail':
      sail(w, p, c.to, START);
      // Coming home onto the dock is not walking into it (GDD 37).
      p.inDock = inSaleZone(p);
      break;
    case 'equip':
      equip(w, c.key, () => capacity(s));
      break;
    case 'saleBuy':
      buySale(w);
      break;
    case 'saleToggle':
      if (!s.market.sale) break;
      p.sell.on = !p.sell.on;
      break;
    case 'saleKeep':
      p.sell.keep = Math.max(0, Math.min(999, Math.floor(c.n) || 0));
      break;
    case 'hire':
      hire(w, c.count, p);
      break;
    case 'role':
      shiftRole(w, c.role, c.delta);
      break;
    case 'area':
      setArea(w, c.area);
      break;
    case 'areaAuto':
      clearArea(w);
      break;
    case 'modBuy':
      buyMod(w, p, c.line);
      break;
    case 'modEquip':
      equipMod(w, p, c.line);
      break;
  }
}

/** Purchases of any kind open the notebook the first time (GDD 33): upgrades, the periodic sale, workers, rake mods. */
const PURCHASES = new Set<Command['t']>(['buy', 'saleBuy', 'hire', 'modBuy']);

export function movePlayer(w: World, p: Player, dt: number) {
  let mx = p.moveX;
  let my = p.moveY;
  if (mx || my) {
    if (mx && my) {
      // keep facing whichever of the two keys matches the current facing
      if (!(DX[p.face] === mx || DY[p.face] === my)) p.face = mx > 0 ? 1 : 3;
    } else p.face = (mx > 0 ? 1 : mx < 0 ? 3 : my > 0 ? 2 : 0) as Dir;
    const len = Math.hypot(mx, my);
    const v = (paceOf(w, p) * dt) / len;
    mx *= v;
    my *= v;
    const walk = walkFor(w, p);
    // In steps of at most a quarter tile, so fast boots neither skip a wall nor the sale zone (GDD 11).
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(my)) / 0.25));
    for (let i = 0; i < n; i++) {
      if (boxFree(walk, p.x + mx / n, p.y)) p.x += mx / n;
      if (boxFree(walk, p.x, p.y + my / n)) p.y += my / n;
      if (inSaleZone(p)) p.swept = true;
    }
  }
}

/** Boots speed up walking, on the harbour and the island; the raft on open water keeps the base pace (GDD 11). */
function paceOf(w: World, p: Player): number {
  const { s } = w;
  if (p.at === 'main') {
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    if (inBounds(s, x, y)) {
      const k = idx(s, x, y);
      if (isWaterType(s.tile[k]) && !w.d.occ[k]) return BASE_SPEED;
    }
  }
  return speedOf(s);
}

/**
 * A scraped tile joins the dry pocket around it. If that pocket touches water anywhere,
 * the whole pocket floods and becomes canal (GDD 13: only tiles reached by the sea become water).
 */
function flood(w: World, x: number, y: number): boolean {
  const { s } = w;
  const region: number[] = [];
  const seen = new Set<number>([idx(s, x, y)]);
  const stack = [idx(s, x, y)];
  let wet = false;
  while (stack.length) {
    const k = stack.pop()!;
    region.push(k);
    const i = k % s.w;
    const j = (k - i) / s.w;
    for (let d = 0; d < 4; d++) {
      const ni = i + DX[d];
      const nj = j + DY[d];
      if (!inBounds(s, ni, nj)) continue;
      const nk = idx(s, ni, nj);
      if (isWaterType(s.tile[nk])) wet = true;
      else if (s.tile[nk] === T.Flat && !w.d.occ[nk] && !seen.has(nk)) {
        seen.add(nk);
        stack.push(nk);
      }
    }
  }
  if (!wet) return false;
  for (const k of region) if (!w.d.occ[k]) s.tile[k] = T.Canal;
  return true;
}

/**
 * F held: every target gains dt ÷ interval hits. Progress stays on each tile when F is let go,
 * the player turns away or someone else carries on (GDD 9). A tile breaks once, when it reaches its hardness.
 * One interval of scraping is one direct hit however many tiles it touches; the rake mods count those (GDD 38).
 */
/** The first time the bag fills, tell that player once; room again re-arms it (GDD 9). `stuck` only marks "told". */
function fullNotice(w: World, p: Player) {
  const full = invTotal(p.inv) >= capacity(w.s);
  if (full && !p.stuck) w.events.push({ type: 'full', pid: p.id });
  p.stuck = full;
}

function scrape(w: World, p: Player, dt: number) {
  const { s } = w;
  const targets = p.scraping ? scrapeTargets(w, p) : [];
  if (!targets.length) return;
  // A full bag does not stop scraping (GDD 9): the overflow goes to the recovery box or stays on the tile.
  const r = p.rake;
  const gain = dt / hitTime(s, p);
  // Damage on top of the steady scrape this tick, per tile; `carried` is 쐐기's stored damage, never carried again.
  const extra = new Map<number, number>();
  const add = (k: number, n: number) => extra.set(k, (extra.get(k) ?? 0) + n);
  const centre = targets[0];
  const crush = wornTier(s, p, 'crush');
  let carried = 0;
  if (crush >= 1 && !s.market.marked.includes(centre.k)) {
    // 돌기촉: the first touch of a centre tile, once per tile whoever scrapes it.
    s.market.marked.push(centre.k);
    add(centre.k, 1);
    w.events.push({ type: 'rake', pid: p.id, line: 'crush', k: centre.k });
  }
  if (crush >= 3 && r.carry > 0) {
    carried = r.carry;
    add(centre.k, carried);
    r.carry = 0;
  }
  r.swing += gain;
  let echoes = 0;
  while (r.swing >= 1 - 1e-9) {
    r.swing -= 1;
    if (rushHit(s, p)) w.events.push({ type: 'rake', pid: p.id, line: 'rush', k: centre.k });
    if (crush >= 2) {
      if (r.power) {
        r.power = false;
        for (const t of targets) add(t.k, 1);
        w.events.push({ type: 'rake', pid: p.id, line: 'crush', k: centre.k });
      }
      r.count.crush++;
      if (r.count.crush % 3 === 0) r.power = true;
    }
    const echo = wornTier(s, p, 'echo');
    if (echo) {
      r.count.echo++;
      if (r.count.echo % (echo >= 3 ? 2 : 4) === 0 && !p.narrow) echoes++;
    }
  }
  const broken: ScrapeTarget[] = [];
  for (const t of targets) {
    const before = s.dmg[t.k];
    const bonus = extra.get(t.k) ?? 0;
    const after = before + gain + bonus;
    if (after >= s.hard[t.k] - 1e-9) {
      if (t.centre && crush >= 3) {
        // 쐐기: what this hit had left over, up to 2, waits for the next centre tile.
        const own = gain + bonus - (t.centre ? carried : 0);
        r.carry = Math.min(2, Math.max(0, Math.min(after - s.hard[t.k], own)));
      }
      broken.push(t);
    } else {
      s.dmg[t.k] = after;
      if (Math.floor(after + 1e-9) > Math.floor(before + 1e-9)) w.events.push({ type: 'hit', k: t.k });
    }
  }
  // Centre first, then nearest, ties by row and column: targets are already in that order (GDD 38).
  for (const t of broken) breakTile(w, p, t);
  for (let i = 0; i < echoes; i++) echo(w, p, centre, targets);
}

/** The salt tile becomes ground: map counts, marks, then the sea if it can reach (GDD 9, 13). Anyone's break. */
function clearTile(w: World, k: number, n: number, dropped: boolean, bonus = 0) {
  const { s } = w;
  const x = k % s.w;
  const y = (k - x) / s.w;
  s.tile[k] = T.Flat;
  s.dmg[k] = 0;
  s.crack[k] = 0;
  const m = s.market.marked.indexOf(k);
  if (m >= 0) s.market.marked.splice(m, 1);
  s.stats.removed++;
  s.stats.removedTimes.push(s.time);
  w.events.push({ type: 'break', k, n, dropped, ...(bonus ? { bonus } : {}) });
  if (flood(w, x, y)) {
    w.events.push({ type: 'water', k });
    rebuild(w); // segments may get longer
  }
}

/** Salt from a tile this player broke: into the bag within the absorb radius, else onto the tile (GDD 9, 28). */
function reward(w: World, p: Player, x: number, y: number, whole: number, anywhere = false): boolean {
  const { s } = w;
  const dist = Math.hypot(x - Math.floor(p.x), y - Math.floor(p.y));
  const dropped = !anywhere && dist > absorbRadius(s.upgrades) + 1e-9;
  if (dropped) addDrop(s, x, y, whole);
  else {
    const space = Math.max(0, capacity(s) - invTotal(p.inv));
    p.inv.salt += Math.min(whole, space);
    const over = Math.max(0, whole - space);
    s.recovery.salt += over; // overflow goes to the recovery box without paying anything (GDD 9)
    if (over) w.events.push({ type: 'overflow', n: over, pid: p.id });
  }
  return dropped;
}

/** One salt tile gives way under the player's rake: reward once, map count once (GDD 9, 28, 38). */
function breakTile(w: World, p: Player, t: ScrapeTarget) {
  const { s } = w;
  // 1 salt, +0.5 with the wide blade, +1 with sorting; 결정 adds to it; fractions carry over (GDD 28, 38).
  const base = yieldPerTile(s.upgrades);
  const bonus = prismBonus(s, p, base);
  const gain = base + bonus + p.yieldAcc;
  const whole = Math.floor(gain + 1e-9);
  p.yieldAcc = Math.max(0, gain - whole);
  if (bonus) w.events.push({ type: 'rake', pid: p.id, line: 'prism', k: t.k });
  clearTile(w, t.k, whole, reward(w, p, t.x, t.y, whole), bonus);
}

/**
 * 메아리: up to one (되울림: three) other salt tiles within 2 of the rake's centre that already have progress
 * lose a point of hardness, nearest to done first. Not this swing's tiles, not protected ones (GDD 38).
 * A tile it finishes gives 1 salt; 종소리 puts it in the bag from any distance.
 */
function echo(w: World, p: Player, centre: ScrapeTarget, targets: ScrapeTarget[]) {
  const { s } = w;
  const tier = wornTier(s, p, 'echo');
  const hit = new Set(targets.map((t) => t.k));
  const near: { k: number; x: number; y: number; left: number }[] = [];
  for (let y = centre.y - 2; y <= centre.y + 2; y++) {
    for (let x = centre.x - 2; x <= centre.x + 2; x++) {
      if (!inBounds(s, x, y) || Math.hypot(x - centre.x, y - centre.y) > 2 + 1e-9) continue;
      const k = idx(s, x, y);
      if (hit.has(k) || s.tile[k] !== T.Salt || s.dmg[k] <= 1e-9 || protectedTile(s, x, y)) continue;
      near.push({ k, x, y, left: s.hard[k] - s.dmg[k] });
    }
  }
  near.sort((a, b) => a.left - b.left || a.y - b.y || a.x - b.x);
  for (const t of near.slice(0, tier >= 2 ? 3 : 1)) {
    w.events.push({ type: 'echo', k: t.k });
    s.dmg[t.k] += 1;
    if (s.dmg[t.k] >= s.hard[t.k] - 1e-9) clearTile(w, t.k, 1, reward(w, p, t.x, t.y, 1, tier >= 3));
    else w.events.push({ type: 'hit', k: t.k });
  }
}

/** A worker finished a tile: the map changes, its salt goes in the worker's load (GDD 37). */
function workerBreak(w: World, k: number) {
  clearTile(w, k, 1, false);
}

function addDrop(s: World['s'], x: number, y: number, n: number) {
  if (n <= 0) return;
  const d = s.drops.find((o) => o.x === x && o.y === y);
  if (d) d.n += n;
  else s.drops.push({ x, y, n });
}

/** Salt on the ground comes to any player with room whose feet are within the absorb radius. */
function absorb(w: World, p: Player) {
  const { s } = w;
  if (!s.drops.length || p.at !== 'main') return;
  const r = absorbRadius(s.upgrades);
  let got = 0;
  for (const d of s.drops) {
    const space = capacity(s) - invTotal(p.inv);
    if (space <= 0) break;
    if (Math.hypot(d.x + 0.5 - p.x, d.y + 0.5 - p.y) > r + 1e-9) continue;
    const n = Math.min(space, d.n);
    d.n -= n;
    p.inv.salt += n;
    got += n;
  }
  if (!got) return;
  s.drops = s.drops.filter((d) => d.n > 0);
  w.events.push({ type: 'absorb', n: got });
}

function wantsPower(b: Building) {
  if (b.kind === 'press') return b.busy || b.inp.salt >= 2;
  if (b.kind === 'shipper') return b.inp.salt + b.inp.brick > 0;
  return false;
}

function updatePower(w: World) {
  const { s } = w;
  let supply = 0;
  let demand = 0;
  for (const b of s.buildings) {
    if (b.kind === 'wheel') supply += -BUILD.wheel.power;
    else if ((b.kind === 'press' || b.kind === 'shipper') && wantsPower(b)) demand += BUILD[b.kind].power;
  }
  // Short supply slows every consumer by the same ratio (GDD 12, single priority class for now).
  s.power = { supply, demand, ratio: demand === 0 ? 1 : Math.min(1, supply / demand) };
}

function produce(w: World, dt: number) {
  const { s } = w;
  const ratio = s.power.ratio;
  const sec = bucketOf(s);
  for (const b of s.buildings) {
    // Working this tick, for the 60 s utilisation shown in the factory window (GDD 24).
    const worked =
      b.kind === 'intake' ? b.out.salt < INTAKE_CAP
      : b.kind === 'press' ? (b.busy || (b.inp.salt >= 2 && b.out.brick < PRESS_OUT_CAP)) && ratio > 0
      : b.kind === 'shipper' ? b.inp.salt + b.inp.brick > 0 && ratio > 0
      : b.kind === 'wheel';
    if (worked) b.busyHist[sec]++;
    switch (b.kind) {
      case 'intake': {
        if (b.out.salt < INTAKE_CAP) {
          b.prog += dt;
          while (b.prog >= INTAKE_TIME - 1e-9 && b.out.salt < INTAKE_CAP) {
            b.prog -= INTAKE_TIME;
            b.out.salt++;
          }
        } else b.prog = Math.min(b.prog, INTAKE_TIME);
        break;
      }
      case 'press': {
        if (!b.busy && b.inp.salt >= 2 && b.out.brick < PRESS_OUT_CAP) {
          b.busy = true;
          b.inp.salt -= 2;
          b.prog = 0;
        }
        if (b.busy) {
          b.prog += dt * ratio;
          if (b.prog >= PRESS_TIME - 1e-9) {
            b.busy = false;
            b.prog = 0;
            b.out.brick++;
          }
        }
        break;
      }
      case 'shipper': {
        if (b.inp.salt + b.inp.brick === 0) {
          b.prog = 0;
          break;
        }
        b.prog += dt * ratio;
        while (b.prog >= SHIP_TIME - 1e-9 && b.inp.salt + b.inp.brick > 0) {
          b.prog -= SHIP_TIME;
          const item: Item = b.inp.brick > 0 ? 'brick' : 'salt';
          b.inp[item]--;
          const hand = item === 'brick' && s.stats.delivered < GOAL_BRICKS;
          if (hand) {
            s.stats.delivered++;
            w.events.push({ type: 'deliver', count: 1 });
          } else {
            earn(s, 'ship', PRICE[item]);
            s.stats.autoEarned += PRICE[item];
            w.events.push({ type: 'sale', amount: PRICE[item], auto: true, source: 'ship', [item]: 1 });
          }
          // Only the shipper counts here: periodic sales and workers are not 선적대 (GDD 37).
          if (!s.stats.firstAutoSale) {
            s.stats.firstAutoSale = true;
            w.events.push({ type: 'firstAuto', text: hand ? '첫 선적대 납품 · 벽돌 1장' : `첫 선적대 매출 +${PRICE[item]}원` });
          }
        }
        break;
      }
    }
  }
}

function canEnter(w: World, buoyId: number) {
  const f = w.s.flows[buoyId];
  if (!f || f.cool > 0) return false;
  const tail = f.items[f.items.length - 1];
  return !tail || tail.pos >= FLOW_GAP;
}

function enter(w: World, buoyId: number, item: Item) {
  const f = w.s.flows[buoyId];
  f.items.push({ item, pos: 0 });
  f.cool = FLOW_INTERVAL;
}

/** Buildings push their output into the buoys beside them. */
function emit(w: World) {
  for (const b of w.s.buildings) {
    const item: Item | null = b.kind === 'intake' ? 'salt' : b.kind === 'press' ? 'brick' : null;
    if (!item) continue;
    for (const o of outlets(w, b)) {
      if (b.out[item] <= 0) break;
      if (!canEnter(w, o.id)) continue;
      b.out[item]--;
      enter(w, o.id, item);
    }
  }
}

function moveFlows(w: World, dt: number) {
  const { s } = w;
  const step = FLOW_SPEED * dt;
  for (const [id, seg] of w.d.segments) {
    const f = s.flows[id];
    f.cool = Math.max(0, f.cool - dt);
    f.blocked = false;
    const end = seg.tiles.length - 0.5;
    let limit = Infinity;
    for (let i = 0; i < f.items.length; i++) {
      const it = f.items[i];
      it.pos = Math.min(it.pos + step, limit);
      if (i === 0 && it.pos >= end) {
        it.pos = end;
        if (deliver(w, seg.target, it.item)) {
          f.items.shift();
          i--;
          limit = Infinity;
          continue;
        }
        f.blocked = true;
      }
      limit = it.pos - FLOW_GAP;
    }
  }
}

function deliver(w: World, target: Segment['target'], item: Item): boolean {
  if (!target) return false;
  if (target.kind === 'buoy') {
    if (!canEnter(w, target.id)) return false;
    enter(w, target.id, item);
    return true;
  }
  const b = w.d.byId.get(target.id);
  if (!b || !accepts(b, item)) return false;
  b.inp[item]++;
  b.recvHist[bucketOf(w.s)]++;
  if (b.kind === 'press' && !w.s.stats.firstPressFeed) w.s.stats.firstPressFeed = true;
  return true;
}

function updateStatus(w: World) {
  const { s } = w;
  for (const b of s.buildings) {
    const outs = b.kind === 'intake' || b.kind === 'press' ? outlets(w, b) : [];
    const full = (b.kind === 'intake' && b.out.salt >= INTAKE_CAP) || (b.kind === 'press' && b.out.brick >= PRESS_OUT_CAP);
    if (full) b.status = outs.length ? 'blocked' : 'full';
    else if (b.kind === 'press') b.status = b.busy ? (s.power.ratio < 1 ? 'power' : 'ok') : 'input';
    else if (b.kind === 'shipper') b.status = b.inp.salt + b.inp.brick > 0 ? (s.power.ratio < 1 ? 'power' : 'ok') : 'idle';
    else b.status = 'ok';
  }
}

/** Kinds bought: each upgrade, the periodic sale, workers and each rake line count once (GDD 8, 37). */
export const kindsOwned = (w: World) => {
  const { s } = w;
  const m = s.market;
  return Object.values(s.upgrades).filter((l) => l > 0).length + (m.sale > 0 ? 1 : 0) + (m.workers.length ? 1 : 0)
    + Object.values(m.mods).filter((l) => l > 0).length;
};

const GOAL_CHECKS: ((w: World) => boolean)[] = [
  // The first two goals count upgrades of any kind (GDD 8).
  (w) => kindsOwned(w) >= 1,
  (w) => kindsOwned(w) >= 2,
  (w) => w.s.buildings.some((b) => b.kind === 'intake'),
  (w) => w.s.buildings.some((b) => b.kind === 'wheel'),
  (w) => w.s.buildings.some((b) => b.kind === 'press'),
  (w) => w.s.stats.firstPressFeed,
  (w) => w.s.stats.firstAutoSale,
  (w) => w.s.stats.removed >= GOAL_REMOVE && w.s.stats.delivered >= GOAL_BRICKS,
];

function updateGoals(w: World) {
  const { s } = w;
  while (s.goal < GOAL_CHECKS.length && GOAL_CHECKS[s.goal](w)) {
    s.goal++;
    w.events.push(s.goal === GOAL_CHECKS.length ? { type: 'win' } : { type: 'goal', index: s.goal });
  }
}

/** Apply commands without advancing time: used while the solo game is paused in a menu (GDD 8). */
export function applyCommands(w: World, commands: Command[]) {
  for (const c of commands) {
    const before = PURCHASES.has(c.t) ? kindsOwned(w) : -1;
    const made = w.events.length;
    const spent = movesMoney(c) ? ledgerBefore(w, c) : null;
    apply(w, c);
    if (spent) ledgerRecord(w, c, spent); // the purchase ledger (01-4): who, what, how much
    // Say whose command it was, so a refusal or a personal notice reaches only that player in co-op.
    for (let i = made; i < w.events.length; i++) (w.events[i] as GameEvent).by ??= c.pid;
    if (before === 0 && kindsOwned(w) > 0) w.events.push({ type: 'notebook' }); // the first purchase opens the notebook (GDD 33)
  }
  if (w.dirty) rebuild(w);
  updateGoals(w);
}

/** One fixed 100 ms step. Order: commands → players → power → production → transport → goals (GDD 26). */
export function step(w: World, commands: Command[] = []) {
  const { s } = w;
  applyCommands(w, commands);
  const dt = TICK;
  // A new second starts: clear that slot of every building's one-minute history.
  if (Math.round(s.time * 10) % 10 === 0) {
    const sec = bucketOf(s);
    for (const b of s.buildings) b.busyHist[sec] = b.recvHist[sec] = 0;
    clearSecond(s);
  }
  for (const p of s.players) {
    movePlayer(w, p, dt);
    rakeClock(s, p, dt);
    scrape(w, p, dt);
    absorb(w, p);
  }
  // Direct pickups first, then the dock, the periodic sale and the workers (GDD 37 order).
  salesTick(w, dt);
  workersTick(w, dt, { walkable: (x, y) => walkable(w, x, y), breakTile: (k) => workerBreak(w, k) });
  for (const p of s.players) fullNotice(w, p); // after the sales: a bag emptied by a sale re-arms the notice (GDD 9)
  postTick(w, dt);
  if (w.dirty) rebuild(w);
  updatePower(w);
  produce(w, dt);
  emit(w);
  moveFlows(w, dt);
  updateStatus(w);
  s.time = Math.round((s.time + dt) * 1000) / 1000;
  const cutoff = s.time - 60;
  while (s.stats.removedTimes.length && s.stats.removedTimes[0] <= cutoff) s.stats.removedTimes.shift();
  updateGoals(w);
}
