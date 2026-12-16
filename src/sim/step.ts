import {
  BASE_SPEED, BUILD, FLOW_GAP, FLOW_INTERVAL, FLOW_SPEED, GOAL_BRICKS, GOAL_REMOVE, HIT_TIME, INTAKE_CAP, INTAKE_TIME,
  PRESS_OUT_CAP, PRESS_TIME, PRICE, SHIP_TIME, TICK, UPGRADES, upgradeCost, type BuildKind, type Item, type UpgradeKey,
} from './data';
import { DX, DY, T, type Building, type Dir, type Player, type Segment, type World } from './types';
import {
  accepts, bucketOf, buildingAt, canPlace, capacity, emptyInv, findInteract, freshHist, idx, inBounds, invTotal, isWaterType, outlets, rebuild,
} from './world';

/** Every change to the world arrives as a command, so co-op can feed the same queue later (GDD 26). */
export type Command =
  | { t: 'input'; pid: number; mx: number; my: number; scrape: boolean }
  | { t: 'interact'; pid: number }
  | { t: 'sell'; pid: number }
  | { t: 'build'; pid: number; kind: BuildKind; x: number; y: number; dir: Dir }
  | { t: 'demolish'; pid: number; x: number; y: number }
  | { t: 'buy'; pid: number; key: UpgradeKey };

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

function boxFree(w: World, x: number, y: number): boolean {
  const x0 = Math.floor(x - FOOT_W);
  const x1 = Math.floor(x + FOOT_W);
  const y0 = Math.floor(y - FOOT_H);
  const y1 = Math.floor(y + FOOT_H);
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) if (!walkable(w, i, j)) return false;
  return true;
}

/** The tile the rake reaches: one tile in front of the feet. */
export function targetTile(w: World, p: Player): { x: number; y: number } | null {
  const x = Math.floor(p.x + DX[p.face] * 0.75);
  const y = Math.floor(p.y + DY[p.face] * 0.75);
  if (!inBounds(w.s, x, y)) return null;
  if (x === Math.floor(p.x) && y === Math.floor(p.y)) return null;
  return { x, y };
}

function apply(w: World, c: Command) {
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
    case 'sell': {
      const t = findInteract(w, p);
      if (!t || t.kind !== 'dock') break;
      const give = Math.min(p.inv.brick, GOAL_BRICKS - s.stats.delivered);
      if (give > 0) {
        s.stats.delivered += give;
        p.inv.brick -= give;
        w.events.push({ type: 'deliver', count: give });
      }
      let amount = 0;
      const sold = { salt: 0, brick: 0 };
      for (const item of ['salt', 'brick'] as Item[]) {
        sold[item] = p.inv[item] + s.recovery[item];
        amount += sold[item] * PRICE[item];
        p.inv[item] = 0;
        s.recovery[item] = 0;
      }
      if (amount > 0) {
        s.money += amount;
        s.stats.earned += amount;
        w.events.push({ type: 'sale', amount, auto: false, ...sold });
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
  }
}

function movePlayer(w: World, p: Player, dt: number) {
  let mx = p.moveX;
  let my = p.moveY;
  if (mx || my) {
    if (mx && my) {
      // keep facing whichever of the two keys matches the current facing
      if (!(DX[p.face] === mx || DY[p.face] === my)) p.face = mx > 0 ? 1 : 3;
    } else p.face = (mx > 0 ? 1 : mx < 0 ? 3 : my > 0 ? 2 : 0) as Dir;
    const len = Math.hypot(mx, my);
    const v = (BASE_SPEED * (1 + 0.1 * w.s.upgrades.boots) * dt) / len;
    mx *= v;
    my *= v;
    if (boxFree(w, p.x + mx, p.y)) p.x += mx;
    if (boxFree(w, p.x, p.y + my)) p.y += my;
  }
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

function scrape(w: World, p: Player, dt: number) {
  const { s } = w;
  const tt = p.scraping ? targetTile(w, p) : null;
  const k = tt ? idx(s, tt.x, tt.y) : -1;
  if (!tt || s.tile[k] !== T.Salt) {
    p.hitTile = -1;
    p.hitTimer = 0;
    return;
  }
  if (invTotal(p.inv) >= capacity(s)) {
    if (p.hitTile !== -2) w.events.push({ type: 'full' });
    p.hitTile = -2;
    p.hitTimer = 0;
    return;
  }
  if (p.hitTile !== k) {
    p.hitTile = k;
    p.hitTimer = 0;
  }
  p.hitTimer += dt;
  while (p.hitTimer >= HIT_TIME - 1e-9) {
    p.hitTimer -= HIT_TIME;
    s.dmg[k]++;
    if (s.dmg[k] < s.hard[k]) {
      w.events.push({ type: 'hit', k });
      continue;
    }
    // Broken: one salt, +50% with the wide blade, fractions carried over (GDD 9).
    s.tile[k] = T.Flat;
    s.dmg[k] = 0;
    s.crack[k] = 0;
    p.hitTile = -1;
    p.hitTimer = 0;
    const gain = 1 + 0.5 * s.upgrades.blade + p.yieldAcc;
    const whole = Math.floor(gain + 1e-9);
    p.yieldAcc = gain - whole;
    const space = capacity(s) - invTotal(p.inv);
    p.inv.salt += Math.min(whole, space);
    s.recovery.salt += Math.max(0, whole - space);
    s.stats.removed++;
    s.stats.removedTimes.push(s.time);
    w.events.push({ type: 'break', k, n: whole });
    if (flood(w, tt.x, tt.y)) {
      w.events.push({ type: 'water', k });
      rebuild(w); // segments may get longer
    }
    break;
  }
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
            s.money += PRICE[item];
            s.stats.earned += PRICE[item];
            s.stats.autoEarned += PRICE[item];
            w.events.push({ type: 'sale', amount: PRICE[item], auto: true });
          }
          if (!s.stats.firstAutoSale) {
            s.stats.firstAutoSale = true;
            w.events.push({ type: 'firstAuto', text: hand ? '첫 자동 납품 · 벽돌 1장' : `첫 자동 매출 +${PRICE[item]}원` });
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

const GOAL_CHECKS: ((w: World) => boolean)[] = [
  (w) => w.s.upgrades.blade >= 1,
  (w) => w.s.upgrades.boots >= 1,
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
  for (const c of commands) apply(w, c);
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
  }
  for (const p of s.players) {
    movePlayer(w, p, dt);
    scrape(w, p, dt);
  }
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
