import {
  BUILD, buildCost, UPGRADES, capacityOf, hitInterval, INTERACT_RANGE, ITEM_NAME, noUpgrades, PRESS_IN_CAP, PRICE, saltPay, saltTenths, SEGMENT_MAX, SHIP_CAP, UPGRADE_ORDER, upgradeCost,
  upgradeLock, WHEEL_MIN_WATER, type BuildKind, type Item, type UpgradeKey,
} from './data';
import { decorSolid, DOCK, generateMap, START, villageDecor } from './map';
import { normalizePurchases } from './ledger';
import { inSaleZone, newMarket, newRake, newSell, normalizeMarket, rushBonus, SALE_TIERS } from './market';
import { newPost, normalizePost, postProps } from './post';
import { DX, DY, T, type Building, type Derived, type Dir, type Inv, type Player, type Segment, type SimState, type World } from './types';

export const emptyInv = (): Inv => ({ salt: 0, brick: 0 });
export const invTotal = (v: Inv) => v.salt + v.brick;

export function newPlayer(id: number, seat = 0): Player {
  const p: Player = {
    // Newcomers arrive in a line along the dock, so nobody stands exactly on someone else.
    id, x: START.x, y: START.y + 0.7 * seat, face: 1, inv: emptyInv(), moveX: 0, moveY: 0, scraping: false, narrow: false, stuck: false, yieldAcc: 0, at: 'main', track: 0,
    inDock: false, sell: newSell(), mod: null, rake: newRake(),
  };
  // Arriving on the dock is not walking into it (GDD 37).
  p.inDock = inSaleZone(p);
  return p;
}

export function createState(seed = 1): SimState {
  const map = generateMap(seed);
  const dock: Building = { id: 1, kind: 'dock', ...DOCK, dir: 1, inp: emptyInv(), out: emptyInv(), prog: 0, busy: false, status: 'ok', paid: 0, ...freshHist(0) };
  return {
    version: 1,
    seed,
    time: 0,
    ...map,
    players: [newPlayer(1)],
    buildings: [dock],
    nextId: 2,
    money: 0,
    upgrades: noUpgrades(),
    drops: [],
    flows: {},
    recovery: emptyInv(),
    stats: { removed: 0, removedTimes: [], delivered: 0, earned: 0, autoEarned: 0, firstPressFeed: false, firstAutoSale: false },
    goal: 0,
    power: { supply: 0, demand: 0, ratio: 1 },
    post: newPost(),
    market: newMarket(),
    purchases: [],
  };
}

export const freshHist = (born: number) => ({ born, busyHist: new Array<number>(60).fill(0), recvHist: new Array<number>(60).fill(0) });
/** Slot of the one-minute history that the current second writes to. */
export const bucketOf = (s: SimState) => Math.floor(s.time + 1e-6) % 60;

export function createWorld(s: SimState = createState()): World {
  // Older saves: upgrades added later start at level 0, and there was no salt on the ground.
  const u = (s.upgrades ?? {}) as Partial<SimState['upgrades']>;
  s.upgrades = noUpgrades();
  for (const k of UPGRADE_ORDER) if (typeof u[k] === 'number') s.upgrades[k] = Math.max(0, Math.min(UPGRADES[k].max, Math.floor(u[k])));
  if (!Array.isArray(s.drops)) s.drops = [];
  for (const p of s.players) {
    const old = p as Player & { hitTimer?: number; hitTile?: number };
    delete old.hitTimer;
    delete old.hitTile;
    p.narrow = !!p.narrow;
    p.stuck = !!p.stuck;
  }
  // Saves from before the history existed load with an empty minute.
  for (const b of s.buildings) {
    if (!Array.isArray(b.busyHist) || b.busyHist.length !== 60 || !Array.isArray(b.recvHist) || b.recvHist.length !== 60) Object.assign(b, freshHist(s.time));
    if (typeof b.born !== 'number') b.born = s.time;
  }
  // Saves from before the post office start with an empty notebook (GDD 36).
  normalizePost(s);
  // Saves from before the field shop: nothing new bought, U open if they already sold (GDD 37).
  normalizeMarket(s);
  // Saves from before the purchase ledger start with an empty one.
  normalizePurchases(s);
  // The village is fixed scenery: lay out the current one, leaving room for whatever already stands there.
  const taken = new Set<number>();
  for (const b of s.buildings) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) taken.add(y * s.w + x);
  for (const p of s.players) taken.add(Math.floor(p.y) * s.w + Math.floor(p.x));
  s.decor = villageDecor().filter((o) => {
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) if (taken.has(y * s.w + x)) return false;
    return true;
  });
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

/** Bag size: the belt upgrades, plus 5 with the post bag on (GDD 35). */
export function capacity(s: SimState) {
  return capacityOf(s.upgrades) + (s.post.gear.includes('bag') ? 5 : 0);
}

/** Seconds per hit: the speed upgrade, plus 10%p with the 덧날 on (GDD 35), and this player's 연타 (GDD 38). */
export function hitTime(s: SimState, p?: Player) {
  const rush = rushBonus(s, p);
  return hitInterval(s.upgrades, (s.post.gear.includes('edge') ? 0.1 : 0) + rush.extra, rush.surge);
}

/** Village scenery and the post office's props, which change with the letters. */
export function allDecor(s: SimState) {
  const taken = (o: { x: number; y: number; w: number; h: number }) =>
    s.buildings.some((b) => o.x < b.x + b.w && b.x < o.x + o.w && o.y < b.y + b.h && b.y < o.y + o.h);
  return [...s.decor, ...postProps(s).filter((o) => !taken(o))];
}

/** A world around a state that is already settled, such as the host's record in co-op: nothing in the state changes. */
export function worldFromState(s: SimState): World {
  const w: World = { s, d: emptyDerived(s), events: [], dirty: false };
  derive(w);
  return w;
}

/** Occupancy, decor blocks and canal segments, from the state alone. Leaves the state itself as it is. */
export function derive(w: World) {
  const { s } = w;
  const d = emptyDerived(s);
  for (const b of s.buildings) {
    d.byId.set(b.id, b);
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) d.occ[idx(s, x, y)] = b.id;
  }
  for (const o of allDecor(s)) {
    if (!decorSolid(o)) continue;
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) d.decorBlock[idx(s, x, y)] = 1;
  }
  w.d = d;
  for (const b of s.buildings) {
    if (b.kind !== 'buoy') continue;
    d.segments.set(b.id, traceSegment(w, b.x, b.y, b.dir, b.id));
  }
}

/** Rebuild everything derived from the saved state: occupancy and canal segments. */
export function rebuild(w: World) {
  const { s } = w;
  derive(w);
  const d = w.d;
  for (const b of s.buildings) if (b.kind === 'buoy' && !s.flows[b.id]) s.flows[b.id] = { items: [], cool: 0, blocked: false };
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

export interface GoalStep {
  stage: 'collect' | 'sell' | 'buy';
  /** What is being saved for: an upgrade, or the periodic sale's first tier. */
  key: UpgradeKey | 'sale';
  /** "채집 속도 1단계", "정기 판매 1단계". */
  name: string;
  cost: number;
  /** collect: salt in hand and salt needed. sell: the expected sale. buy: money and price. */
  have: number;
  need: number;
}

/**
 * Where the player is on the first two goals: collect salt, walk into the dock to sell, open the shop and buy
 * (GDD 8, 23). Goal 1 points at the periodic sale, or if it is bought, the first upgrade not owned yet.
 * A step already done is skipped. Null after those goals.
 */
export function goalStep(w: World, p: Player): GoalStep | null {
  const { s } = w;
  if (s.goal > 1) return null;
  let key: GoalStep['key'] | undefined;
  if (s.goal === 0) key = 'speed';
  else key = !s.market.sale ? 'sale' : UPGRADE_ORDER.find((k) => !s.upgrades[k] && !upgradeLock(s.upgrades, k));
  if (!key) return null;
  const cost = key === 'sale' ? SALE_TIERS[0].cost : upgradeCost(key, s.upgrades[key]);
  const name = key === 'sale' ? '정기 판매 1단계' : `${UPGRADES[key].name} ${s.upgrades[key] + 1}단계`;
  if (s.money >= cost) return { stage: 'buy', key, name, cost, have: s.money, need: cost };
  const worth = saltPay(s.upgrades, p.inv.salt + s.recovery.salt, s.market.carry).won + (p.inv.brick + s.recovery.brick) * PRICE.brick;
  if (s.money + worth >= cost) return { stage: 'sell', key, name, cost, have: worth, need: cost - s.money };
  const need = Math.ceil(((cost - s.money) * 10) / saltTenths(s.upgrades));
  return { stage: 'collect', key, name, cost, have: Math.min(p.inv.salt + s.recovery.salt, need), need };
}

/** What E would do right now for this player. */
export function findInteract(w: World, p: Player): InteractTarget {
  if (p.at !== 'main') return null;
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

// ── factory diagnosis (GDD 24: utilisation → cause → E marks the spot) ──

/** Share of the last minute (or of its life, if younger) a building spent working, 0..1. */
export function utilization(w: World, b: Building): number {
  const span = Math.min(60, Math.max(1, Math.floor(w.s.time - b.born)));
  const sec = bucketOf(w.s);
  let busy = 0;
  // The current second is still filling, so count the `span` full seconds before it.
  for (let i = 1; i <= span; i++) busy += b.busyHist[(sec - i + 60) % 60];
  return Math.min(1, busy / (span * 10));
}

/** Items a building received per second over the last `secs` full seconds. */
export function intakeRate(w: World, b: Building, secs = 10): number {
  const span = Math.min(secs, Math.max(1, Math.floor(w.s.time - b.born)));
  const sec = bucketOf(w.s);
  let n = 0;
  for (let i = 1; i <= span; i++) n += b.recvHist[(sec - i + 60) % 60];
  return n / span;
}

export const DIR_NAME = ['북', '동', '남', '서'];

/** Korean particle after a word: 이/가, 을/를, 은/는, 으로/로. */
export function josa(word: string, withCoda: string, without: string): string {
  const c = word.charCodeAt(word.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return word + without;
  const coda = (c - 0xac00) % 28;
  if (withCoda === '으로') return word + (coda === 0 || coda === 8 ? '로' : '으로');
  return word + (coda ? withCoda : without);
}

/** "압축기 동쪽" for a tile: the nearest machine or dock and the side the tile is on. */
export function placeName(w: World, x: number, y: number): string {
  let best: Building | undefined;
  let bestD = Infinity;
  for (const b of w.s.buildings) {
    if (b.kind === 'buoy') continue;
    const d = Math.hypot(b.x + b.w / 2 - (x + 0.5), b.y + b.h / 2 - (y + 0.5));
    if (d < bestD) {
      best = b;
      bestD = d;
    }
  }
  if (!best) return '';
  const name = best.kind === 'dock' ? '부두' : BUILD[best.kind].name;
  const dx = x + 0.5 - (best.x + best.w / 2);
  const dy = y + 0.5 - (best.y + best.h / 2);
  const dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
  return `${name} ${DIR_NAME[dir]}쪽`;
}

/** Could this building ever take the item, ignoring how full it is now? */
const takesKind = (b: Building, item: Item) => b.kind === 'shipper' || (b.kind === 'press' && item === 'salt');

/** The closest water tile to a building's middle, as a compass word and a distance in tiles (null if there is no water). */
function nearestWater(w: World, b: Building): { dir: string; tiles: number } | null {
  const { s } = w;
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  let best: { dx: number; dy: number; d: number } | null = null;
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      if (!isWaterType(s.tile[y * s.w + x])) continue;
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.hypot(dx, dy);
      if (!best || d < best.d) best = { dx, dy, d };
    }
  }
  if (!best) return null;
  const dir = Math.abs(best.dx) >= Math.abs(best.dy) ? (best.dx > 0 ? DIR_NAME[1] : DIR_NAME[3]) : best.dy > 0 ? DIR_NAME[2] : DIR_NAME[0];
  return { dir, tiles: Math.round(best.d) };
}

export interface Problem {
  title: string;
  text: string;
  /** Building to mark with E. */
  mark: number;
  /** Which link of intake → press → shipper is cut: 0, 1, or null. */
  link: 0 | 1 | null;
  item: Item;
  /** The one-line warning banner for it (board 20). */
  notice: { title: string; text: string };
}

/** The first thing stopping the factory, worded as what to do about it. */
export function diagnose(w: World): Problem | null {
  const { s } = w;
  let backlog: Problem | null = null;
  for (const [id, seg] of w.d.segments) {
    const f = s.flows[id];
    if (!f?.blocked || !f.items.length) continue;
    const item = f.items[0].item;
    const link = item === 'salt' ? 0 : 1;
    const buoy = w.d.byId.get(id)!;
    const target = seg.target?.kind === 'building' ? w.d.byId.get(seg.target.id) : undefined;
    if (seg.target?.kind === 'buoy') continue; // the next buoy is the one that is stuck
    if (target && takesKind(target, item)) {
      // A busy machine with a queue is a bottleneck, not a stop.
      if (target.status === 'ok') continue;
      backlog ??= {
        title: `${josa(BUILD[target.kind as BuildKind].name, '이', '가')} 가득 찼어요`,
        text: `${josa(ITEM_NAME[item], '이', '가')} 앞에서 기다리고 있어요. 다음 공정이 멈췄는지 확인하세요.`,
        notice: { title: '공정 대기', text: `${BUILD[target.kind as BuildKind].name} 앞 ${ITEM_NAME[item]} 대기` },
        mark: target.id, link, item,
      };
      continue;
    }
    // Wrong way: try the other three directions for one that reaches a machine taking this item.
    const where = placeName(w, buoy.x, buoy.y);
    const order = [((seg.dir + 2) % 4) as Dir, ((seg.dir + 1) % 4) as Dir, ((seg.dir + 3) % 4) as Dir];
    // Prefer a turn that reaches a machine directly, then one that hands over to another buoy.
    const reach = (d: Dir) => {
      const alt = traceSegment(w, buoy.x, buoy.y, d, buoy.id);
      const t = alt.target ? w.d.byId.get(alt.target.id) : undefined;
      return !t ? 0 : t.kind === 'buoy' ? 1 : takesKind(t, item) ? 2 : 0;
    };
    const ranked = order.map((d) => ({ d, r: reach(d) })).filter((o) => o.r > 0).sort((a, b) => b.r - a.r);
    for (const { d } of ranked) {
      return {
        title: d === (seg.dir + 2) % 4 ? '부표가 반대 방향을 향하고 있어요' : '부표 방향이 어긋났어요',
        text: `${where} 부표를 ${DIR_NAME[d]}쪽으로 돌리세요. 연결이 복구되면 저장된 ${josa(ITEM_NAME[item], '이', '가')} 이동합니다.`,
        mark: id, link, item,
        notice: { title: '운송 중단', text: `${where} 부표 방향 확인` },
      };
    }
    return {
      title: '물길 끝에 받을 곳이 없어요',
      text: `${where} 부표가 보낸 ${josa(ITEM_NAME[item], '이', '가')} 멈췄어요. 방향을 바꾸거나 끝에 설비를 놓으세요.`,
      mark: id, link, item,
      notice: { title: '운송 중단', text: `${where} 물길 끝 확인` },
    };
  }
  if (backlog) return backlog;
  for (const b of s.buildings) {
    if (b.status !== 'full') continue;
    const item: Item = b.kind === 'intake' ? 'salt' : 'brick';
    const name = BUILD[b.kind as BuildKind].name;
    // No water around it at all (the far spring): a buoy cannot be placed yet, so say where the nearest canal is.
    if (adjacentWater(w, b.x, b.y, b.w, b.h) === 0) {
      const far = nearestWater(w, b);
      const where = far ? ` 가장 가까운 물길은 ${far.dir}쪽 약 ${far.tiles}칸 거리예요.` : '';
      return {
        title: '옆에 물길이 없어요',
        text: `${name} 주변에 물이 없어서 ${josa(ITEM_NAME[item], '을', '를')} 내보낼 수 없어요.${where} 그쪽에서 여기까지 소금층을 긁어 물길을 잇고 방향 부표를 놓으세요.`,
        mark: b.id, link: b.kind === 'intake' ? 0 : 1, item,
        notice: { title: '물길 없음', text: `${name} 주변에 물길 잇기` },
      };
    }
    return {
      title: '내보낼 부표가 없어요',
      text: `${BUILD[b.kind as BuildKind].name} 옆 물길에 방향 부표를 놓아 ${josa(ITEM_NAME[item], '을', '를')} 보내세요.`,
      mark: b.id, link: b.kind === 'intake' ? 0 : 1, item,
      notice: { title: '출구 없음', text: `${BUILD[b.kind as BuildKind].name} 옆에 부표 놓기` },
    };
  }
  if (s.power.ratio < 1) {
    const wheel = s.buildings.find((b) => b.kind === 'wheel') ?? s.buildings.find((b) => b.kind === 'press');
    return {
      title: '전력이 부족해요',
      text: `설비가 ${s.power.demand}kW를 쓰는데 물레는 ${s.power.supply}kW를 만들어요. 물레를 더 놓으세요.`,
      mark: wheel?.id ?? 0, link: null, item: 'salt',
      notice: { title: '전력 부족', text: `사용 ${s.power.demand}kW · 공급 ${s.power.supply}kW` },
    };
  }
  return null;
}
