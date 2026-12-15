import { BUILD, buildCost, BASE_CAPACITY, INTERACT_RANGE, PRESS_IN_CAP, SEGMENT_MAX, SHIP_CAP, WHEEL_MIN_WATER, type BuildKind, type Item } from './data';
import { DOCK, generateMap, START } from './map';
import { DX, DY, T, type Building, type Derived, type Dir, type Inv, type Player, type Segment, type SimState, type World } from './types';

export const emptyInv = (): Inv => ({ salt: 0, brick: 0 });
export const invTotal = (v: Inv) => v.salt + v.brick;

export function newPlayer(id: number): Player {
  return { id, x: START.x, y: START.y, face: 1, inv: emptyInv(), moveX: 0, moveY: 0, scraping: false, hitTimer: 0, hitTile: -1, yieldAcc: 0 };
}

export function createState(seed = 1): SimState {
  const map = generateMap(seed);
  const dock: Building = { id: 1, kind: 'dock', ...DOCK, dir: 1, inp: emptyInv(), out: emptyInv(), prog: 0, busy: false, status: 'ok', paid: 0 };
  return {
    version: 1,
    seed,
    time: 0,
    ...map,
    players: [newPlayer(1)],
    buildings: [dock],
    nextId: 2,
    money: 0,
    upgrades: { blade: 0, boots: 0, belt: 0 },
    flows: {},
    recovery: emptyInv(),
    stats: { removed: 0, removedTimes: [], delivered: 0, earned: 0, autoEarned: 0, firstPressFeed: false, firstAutoSale: false },
    goal: 0,
    power: { supply: 0, demand: 0, ratio: 1 },
  };
}

export function createWorld(s: SimState = createState()): World {
  const w: World = { s, d: emptyDerived(s), events: [], dirty: true };
  rebuild(w);
  return w;
}

function emptyDerived(s: SimState): Derived {
  return { occ: new Int32Array(s.w * s.h), decorBlock: new Uint8Array(s.w * s.h), segments: new Map(), byId: new Map() };
}

export const idx = (s: SimState, x: number, y: number) => y * s.w + x;
export const inBounds = (s: SimState, x: number, y: number) => x >= 0 && y >= 0 && x < s.w && y < s.h;
export const isWaterType = (t: number) => t === T.Sea || t === T.Canal;
export function isWater(s: SimState, x: number, y: number) {
  return inBounds(s, x, y) && isWaterType(s.tile[idx(s, x, y)]);
}

export function capacity(s: SimState) {
  return BASE_CAPACITY + 5 * s.upgrades.belt;
}

/** Rebuild everything derived from the saved state: occupancy and canal segments. */
export function rebuild(w: World) {
  const { s } = w;
  const d = emptyDerived(s);
  for (const b of s.buildings) {
    d.byId.set(b.id, b);
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) d.occ[idx(s, x, y)] = b.id;
  }
  for (const o of s.decor) {
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) d.decorBlock[idx(s, x, y)] = 1;
  }
  w.d = d;
  for (const b of s.buildings) {
    if (b.kind !== 'buoy') continue;
    d.segments.set(b.id, traceSegment(w, b.x, b.y, b.dir, b.id));
    if (!s.flows[b.id]) s.flows[b.id] = { items: [], cool: 0, blocked: false };
  }
  // Drop flows of buoys that no longer exist; their cargo goes to the recovery box (GDD 12).
  for (const key of Object.keys(s.flows)) {
    const id = Number(key);
    if (d.segments.has(id)) continue;
    for (const it of s.flows[id].items) s.recovery[it.item]++;
    delete s.flows[id];
  }
  // A shorter segment pulls its cargo back to the new end.
  for (const [id, seg] of d.segments) {
    const end = seg.tiles.length - 0.5;
    for (const it of s.flows[id].items) it.pos = Math.min(it.pos, end);
  }
  w.dirty = false;
}

export function buildingAt(w: World, x: number, y: number): Building | undefined {
  if (!inBounds(w.s, x, y)) return undefined;
  const id = w.d.occ[idx(w.s, x, y)];
  return id ? w.d.byId.get(id) : undefined;
}

/**
 * Follow a buoy's direction across water: up to 8 tiles, stopping before another buoy
 * (hand-over) or before land; a building on that land is the delivery target (GDD 13).
 */
export function traceSegment(w: World, x: number, y: number, dir: Dir, buoyId: number): Segment {
  const { s } = w;
  const tiles = [idx(s, x, y)];
  let cx = x + DX[dir];
  let cy = y + DY[dir];
  while (tiles.length < SEGMENT_MAX && isWater(s, cx, cy)) {
    const b = buildingAt(w, cx, cy);
    if (b && b.kind === 'buoy' && b.id !== buoyId) break;
    tiles.push(idx(s, cx, cy));
    cx += DX[dir];
    cy += DY[dir];
  }
  let target: Segment['target'] = null;
  const next = buildingAt(w, cx, cy);
  if (next && next.id !== buoyId) {
    if (next.kind === 'buoy') target = { kind: 'buoy', id: next.id };
    else if (!isWater(s, cx, cy)) target = { kind: 'building', id: next.id };
  }
  return { buoy: buoyId, dir, tiles, target };
}

export function accepts(b: Building, item: Item): boolean {
  if (b.kind === 'press') return item === 'salt' && b.inp.salt < PRESS_IN_CAP;
  if (b.kind === 'shipper') return b.inp.salt + b.inp.brick < SHIP_CAP;
  return false;
}

/** Buoys next to a building that do not point back into it: where its output leaves. */
export function outlets(w: World, b: Building): Building[] {
  const out: Building[] = [];
  const seen = new Set<number>();
  const consider = (x: number, y: number) => {
    const o = buildingAt(w, x, y);
    if (!o || o.kind !== 'buoy' || seen.has(o.id)) return;
    const tx = o.x + DX[o.dir];
    const ty = o.y + DY[o.dir];
    if (tx >= b.x && tx < b.x + b.w && ty >= b.y && ty < b.y + b.h) return;
    seen.add(o.id);
    out.push(o);
  };
  for (let x = b.x; x < b.x + b.w; x++) {
    consider(x, b.y - 1);
    consider(x, b.y + b.h);
  }
  for (let y = b.y; y < b.y + b.h; y++) {
    consider(b.x - 1, y);
    consider(b.x + b.w, y);
  }
  return out;
}

export function adjacentWater(w: World, x: number, y: number, bw: number, bh: number): number {
  let n = 0;
  for (let i = x; i < x + bw; i++) n += +isWater(w.s, i, y - 1) + +isWater(w.s, i, y + bh);
  for (let j = y; j < y + bh; j++) n += +isWater(w.s, x - 1, j) + +isWater(w.s, x + bw, j);
  return n;
}

export function owned(w: World, kind: BuildKind) {
  return w.s.buildings.filter((b) => b.kind === kind).length;
}

export function priceOf(w: World, kind: BuildKind) {
  return buildCost(kind, owned(w, kind));
}

/** Where a building would stand and whether it can (GDD 12). Collision uses the footprint only. */
export function canPlace(w: World, kind: BuildKind, x: number, y: number): { ok: boolean; reason: string; cost: number } {
  const { s } = w;
  const def = BUILD[kind];
  const cost = priceOf(w, kind);
  const fail = (reason: string) => ({ ok: false, reason, cost });
  for (let j = y; j < y + def.h; j++) {
    for (let i = x; i < x + def.w; i++) {
      if (!inBounds(s, i, j)) return fail('지도 밖이에요.');
      const k = idx(s, i, j);
      if (w.d.occ[k] || w.d.decorBlock[k]) return fail('이미 다른 것이 있어요.');
      const t = s.tile[k];
      if (kind === 'buoy') {
        if (!isWaterType(t)) return fail('부표는 물길 위에만 놓을 수 있어요.');
      } else if (t === T.Spring) {
        if (kind !== 'intake') return fail('염천 위에는 취수기만 놓을 수 있어요.');
      } else if (t !== T.Ground && t !== T.Flat) {
        return fail(t === T.Salt ? '소금층 위에는 지을 수 없어요. 먼저 긁어 내세요.' : '땅 위에 지어야 해요.');
      }
    }
  }
  if (kind === 'intake') {
    let spring = false;
    for (let j = y; j < y + def.h; j++) for (let i = x; i < x + def.w; i++) spring ||= s.tile[idx(s, i, j)] === T.Spring;
    if (!spring) return fail('취수기는 염천을 덮어야 해요.');
  }
  if (kind === 'wheel' && adjacentWater(w, x, y, def.w, def.h) < WHEEL_MIN_WATER) return fail('물레는 물가 2칸 이상에 붙여야 해요.');
  for (const p of s.players) {
    if (p.x > x - 0.3 && p.x < x + def.w + 0.3 && p.y > y - 0.2 && p.y < y + def.h + 0.2) return fail('캐릭터가 서 있는 자리예요.');
  }
  if (s.money < cost) return fail(`자금이 ${cost - s.money}원 모자라요.`);
  return { ok: true, reason: '', cost };
}

export type InteractTarget =
  | { kind: 'dock'; b: Building }
  | { kind: 'take'; b: Building; item: Item; count: number }
  | { kind: 'deposit'; b: Building; item: Item; count: number }
  | null;

function distToRect(px: number, py: number, b: Building) {
  const dx = Math.max(b.x - px, 0, px - (b.x + b.w));
  const dy = Math.max(b.y - py, 0, py - (b.y + b.h));
  return Math.hypot(dx, dy);
}

/** What E would do right now for this player. */
export function findInteract(w: World, p: Player): InteractTarget {
  const space = capacity(w.s) - invTotal(p.inv);
  let best: InteractTarget = null;
  let bestD = INTERACT_RANGE;
  for (const b of w.s.buildings) {
    if (b.kind === 'buoy') continue;
    const d = distToRect(p.x, p.y, b);
    if (d > bestD) continue;
    let t: InteractTarget = null;
    if (b.kind === 'dock') t = { kind: 'dock', b };
    else if (b.out.brick > 0 && space > 0) t = { kind: 'take', b, item: 'brick', count: Math.min(b.out.brick, space) };
    else if (b.out.salt > 0 && space > 0) t = { kind: 'take', b, item: 'salt', count: Math.min(b.out.salt, space) };
    else if (b.kind === 'press' && p.inv.salt > 0 && b.inp.salt < PRESS_IN_CAP) t = { kind: 'deposit', b, item: 'salt', count: Math.min(p.inv.salt, PRESS_IN_CAP - b.inp.salt) };
    if (t) {
      best = t;
      bestD = d;
    }
  }
  return best;
}
