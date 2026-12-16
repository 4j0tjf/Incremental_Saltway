// 부두 진입 판매, 현장 상점, 정기 판매, 염전 일꾼, 갈퀴 개조 (GDD 37, 38).
// Pure rules: no DOM. step.ts calls these in the order the GDD gives for one tick:
// direct pickup and finished work first, then dock entry → periodic sale → workers' loads.

import { GOAL_BRICKS, PRICE, saltPay } from './data';
import { DOCK } from './map';
import { isDone, MARKED } from './post';
import { DX, DY, T, type Player, type SimState, type World } from './types';

// ── money by source (board 45) ──

export type Source = 'dock' | 'sale' | 'crew' | 'ship';
export const SOURCES: Source[] = ['dock', 'sale', 'crew', 'ship'];
export const SOURCE_NAME: Record<Source, string> = { dock: '부두 진입', sale: '정기 판매', crew: '일꾼', ship: '선적대' };

// ── periodic sale (GDD 37) ──

/** Tier n (1–5): price and seconds between sales. Each needs the one before. */
export const SALE_TIERS = [
  { name: '정기 판매 개방', cost: 10, period: 5 },
  { name: '빠른 수거', cost: 20, period: 3 },
  { name: '급행 수거', cost: 40, period: 2 },
  { name: '상시 운송', cost: 80, period: 1 },
  { name: '직통 운송', cost: 160, period: 0.5 },
] as const;
export const salePeriod = (tier: number) => (tier > 0 ? SALE_TIERS[tier - 1].period : 0);
/** Salt kept back: the presets, then typed in (board 41). */
export const KEEP_PRESETS = [0, 5, 10, 20];

// ── salt workers (GDD 37: 염전 일꾼, small dolls made of salt) ──

export type Role = 'collect' | 'dig' | 'mixed' | 'idle';
export const ROLES: Role[] = ['collect', 'dig', 'mixed', 'idle'];
export const ROLE_INFO: Record<Role, { name: string; desc: string }> = {
  collect: { name: '수거', desc: '반경 8칸 소금 줍기' },
  dig: { name: '채취', desc: '지정 구역만 채취하기' },
  mixed: { name: '혼합', desc: '수거 후 남은 시간에 채취' },
  idle: { name: '대기', desc: '작업 중단 · 적재분 판매' },
};
export const WORKER_MAX = 20;
export const WORKER_SPEED = 4; // tiles per second
export const COLLECT_RADIUS = 8; // tiles around the player
export const WORKER_LOAD = 10;
export const SELL_WAIT = 3; // seconds after the first pickup
export const DIG_TIME = 6; // seconds per point of hardness
export const AREA_MAX = 12;
/** The next worker costs 10 + 2n with n already hired. */
export const workerCost = (n: number) => 10 + 2 * n;
/** Price of hiring `count` more with `have` already: only the places left are counted. */
export function hireCost(have: number, count: number) {
  const n = Math.max(0, Math.min(count, WORKER_MAX - have));
  let sum = 0;
  for (let i = 0; i < n; i++) sum += workerCost(have + i);
  return { n, cost: sum };
}

export interface Worker {
  id: number;
  role: Role;
  /** Feet in tiles, like a player. */
  x: number;
  y: number;
  load: number;
  /** Seconds since the first pickup of this load. */
  wait: number;
  task: 'none' | 'collect' | 'dig' | 'follow';
  /** Tile the task is about: a drop for collect, a salt tile for dig. -1 for none. */
  goal: number;
  /** Tiles still to walk, next first. */
  path: number[];
  /** Seconds before a mixed worker looks for salt on the ground again. */
  think: number;
  /** Sim time of the last sale, for the coin pose. */
  soldAt: number;
}

export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

// ── rake mods (GDD 38) ──

export type ModLine = 'rush' | 'crush' | 'prism' | 'echo';
export const MOD_LINES: ModLine[] = ['rush', 'crush', 'prism', 'echo'];
export const MOD_COST = [30, 60, 120];
export interface ModDef {
  name: string;
  sub: string;
  /** The final form's name and line, for the banner (boards 46–49). */
  final: string;
  pitch: string;
  tiers: [string, string][];
}
export const MODS: Record<ModLine, ModDef> = {
  rush: {
    name: '연타', sub: '빠른 연속 채집', final: '물살 갈퀴', pitch: '타격을 이어 갈수록 작업이 빨라집니다.',
    tiers: [
      ['박차', '한 번 긁을 때마다 타격 빈도 +5%p · 최대 5중첩'],
      ['가속 톱니', '최대 10중첩 · 유지 시간 2초 → 4초'],
      ['물살 갈퀴', '10중첩에서 4초 동안 타격 빈도 1.5배 · 끝나면 초기화'],
    ],
  },
  crush: {
    name: '파쇄', sub: '단단한 소금층', final: '쐐기 갈퀴', pitch: '단단한 층을 깨고 남은 힘을 저장합니다.',
    tiers: [
      ['돌기촉', '중앙 칸에 처음 가하는 첫 타격의 경도 피해 +1'],
      ['축력 손잡이', '직접 타격 3회마다 다음 타격은 모든 대상의 경도 피해 +1'],
      ['쐐기 갈퀴', '중앙 칸의 초과 피해를 최대 2점까지 다음 칸에 전달'],
    ],
  },
  prism: {
    name: '결정', sub: '추가 수확', final: '별소금 갈퀴', pitch: '같은 수의 소금 칸에서 더 많이 얻습니다.',
    tiers: [
      ['정제 홈', '직접 완파 5칸마다 소금 1개 추가'],
      ['쌍결정', '10칸마다 해당 칸의 기본 수확분을 한 번 더 획득'],
      ['별소금 갈퀴', '20칸마다 다음 5칸의 기본 수확분 두 배'],
    ],
  },
  echo: {
    name: '메아리', sub: '남은 칸 마무리', final: '종소리 갈퀴', pitch: '긁다 남긴 소금 칸을 가까이에서 마무리합니다.',
    tiers: [
      ['잔울림', '직접 타격 4회마다 진행 중인 다른 한 칸의 경도 −1'],
      ['되울림', '한 번에 최대 3칸 · 완료에 가까운 칸부터'],
      ['종소리 갈퀴', '2회마다 발동 · 메아리로 깬 소금을 바로 짐에 넣기'],
    ],
  },
};

/** Per player, per line where the GDD says so: counts toward the next trigger and stored effects. */
export interface RakeState {
  /** Share of the next direct hit. A hit is one swing, however many tiles it touches. */
  swing: number;
  /** 연타: stacks, seconds before they drop, seconds of 물살 left. */
  stacks: number;
  hold: number;
  surge: number;
  /** Direct hits (축력, 메아리) or direct breaks (결정) toward the next trigger, per line. */
  count: Record<ModLine, number>;
  /** 축력: the next hit is charged. */
  power: boolean;
  /** 쐐기: damage stored for the next centre tile; it is not carried again. */
  carry: number;
  /** 별소금: tiles left whose base yield doubles. */
  star: number;
}

export const newRake = (): RakeState => ({
  swing: 0, stacks: 0, hold: 0, surge: 0, count: { rush: 0, crush: 0, prism: 0, echo: 0 }, power: false, carry: 0, star: 0,
});

// ── the saved state ──

export interface MarketState {
  /** Tenths of a won left over from selling salt at a fractional price, shared by the archipelago (GDD 39). */
  carry: number;
  /** The first dock sale is done: U opens the field shop anywhere (GDD 37). */
  opened: boolean;
  /** Periodic sale tier, 0 before it is bought. Shared. */
  sale: number;
  workers: Worker[];
  nextWorker: number;
  area: Area | null;
  /** The area ran out of salt; told once. */
  dry: boolean;
  /** Tiers owned per rake line. Shared; each player wears one line. */
  mods: Record<ModLine, number>;
  /** Money by source in total, and per second over the last minute. */
  ledger: Record<Source, number>;
  hist: Record<Source, number[]>;
  /** Tiles that already took 돌기촉's first-hit bonus, kept until they break. */
  marked: number[];
}

const emptyHist = () => ({ dock: new Array<number>(60).fill(0), sale: new Array<number>(60).fill(0), crew: new Array<number>(60).fill(0), ship: new Array<number>(60).fill(0) });

export function newMarket(): MarketState {
  return {
    opened: false, carry: 0, sale: 0, workers: [], nextWorker: 1, area: null, dry: false,
    mods: { rush: 0, crush: 0, prism: 0, echo: 0 },
    ledger: { dock: 0, sale: 0, crew: 0, ship: 0 }, hist: emptyHist(), marked: [],
  };
}

export const newSell = () => ({ on: true, keep: 0, left: 0 });

/** In the dock's 2 × 3 sale zone (GDD 37: the walkable dock floor). */
export const inSaleZone = (p: Player) => p.at === 'main' && p.x >= DOCK.x && p.x < DOCK.x + DOCK.w && p.y >= DOCK.y && p.y < DOCK.y + DOCK.h;

/**
 * Older saves: new features start unbought; a save that already sold or bought something opens U.
 * Nobody standing on the dock when the game loads counts as having walked in (GDD 37).
 */
export function normalizeMarket(s: SimState) {
  const m = (s.market ?? {}) as Partial<MarketState>;
  const fresh = newMarket();
  const merged: MarketState = { ...fresh, ...m } as MarketState;
  merged.mods = { ...fresh.mods, ...(m.mods ?? {}) };
  merged.ledger = { ...fresh.ledger, ...(m.ledger ?? {}) };
  const hist = (m.hist ?? {}) as Partial<MarketState['hist']>;
  merged.hist = emptyHist();
  for (const k of SOURCES) if (Array.isArray(hist[k]) && hist[k]!.length === 60) merged.hist[k] = hist[k]!;
  if (!Array.isArray(merged.workers)) merged.workers = [];
  if (!Array.isArray(merged.marked)) merged.marked = [];
  if (typeof merged.carry !== 'number' || !(merged.carry >= 0)) merged.carry = 0;
  // Only a save from before the field shop is opened this way; a current one keeps what it says.
  if (!s.market && (s.stats.earned > 0 || Object.values(s.upgrades).some((l) => l > 0))) merged.opened = true;
  // Targets are worked out again on return (GDD 37).
  for (const wk of merged.workers) {
    wk.task = 'none';
    wk.goal = -1;
    wk.path = [];
    wk.think = 0;
    if (typeof wk.wait !== 'number') wk.wait = 0;
    if (typeof wk.soldAt !== 'number') wk.soldAt = -99;
  }
  s.market = merged;
  for (const p of s.players) {
    const sell = (p.sell ?? {}) as Partial<Player['sell']>;
    p.sell = { ...newSell(), ...sell };
    if (p.mod && !MOD_LINES.includes(p.mod)) p.mod = null;
    p.mod ??= null;
    const r = (p.rake ?? {}) as Partial<RakeState>;
    p.rake = { ...newRake(), ...r, count: { ...newRake().count, ...(r.count ?? {}) } };
    p.inDock = inSaleZone(p);
  }
}

const bucket = (s: SimState) => Math.floor(s.time + 1e-6) % 60;

/** Money in from a source: the balance, the totals and the last minute (board 45). */
export function earn(s: SimState, src: Source, amount: number) {
  if (amount <= 0) return;
  s.money += amount;
  s.stats.earned += amount;
  s.market.ledger[src] += amount;
  s.market.hist[src][bucket(s)] += amount;
}

/** Each source's takings over the last minute. */
export function recentLedger(s: SimState): Record<Source, number> {
  const out = { dock: 0, sale: 0, crew: 0, ship: 0 };
  for (const k of SOURCES) out[k] = s.market.hist[k].reduce((a, b) => a + b, 0);
  return out;
}

/** Start of a new second: clear that slot of the minute. */
export function clearSecond(s: SimState) {
  const b = bucket(s);
  for (const k of SOURCES) s.market.hist[k][b] = 0;
}

// ── selling ──

/** Salt this player can sell now: the bag less what they keep back. Nothing is reserved yet (GDD 37). */
export const sellableSalt = (p: Player) => Math.max(0, p.inv.salt - p.sell.keep);

/**
 * What walking into the sale zone would do (GDD 37): bricks go to the public delivery first and the rest sell
 * at 6, sellable salt at 2, from the bag and the shared recovery box.
 */
export function dockQuote(s: SimState, p: Player) {
  const salt = sellableSalt(p) + s.recovery.salt;
  const bricks = p.inv.brick + s.recovery.brick;
  const give = Math.min(bricks, Math.max(0, GOAL_BRICKS - s.stats.delivered));
  const brick = bricks - give;
  // The quote uses the same carry as the real sale but never writes it (GDD 39).
  return { salt, brick, give, amount: saltPay(s.upgrades, salt, s.market.carry).won + brick * PRICE.brick };
}

/** Stepping into the sale zone from outside: one settlement, no window (GDD 37). */
export function dockEntry(w: World, p: Player) {
  const { s } = w;
  const q = dockQuote(s, p);
  if (q.give) {
    // From the bag first, then the box.
    const fromBag = Math.min(p.inv.brick, q.give);
    p.inv.brick -= fromBag;
    s.recovery.brick -= q.give - fromBag;
    s.stats.delivered += q.give;
    w.events.push({ type: 'deliver', count: q.give });
  }
  const saltBag = sellableSalt(p);
  p.inv.salt -= saltBag;
  p.inv.brick = 0;
  s.recovery.salt = 0;
  s.recovery.brick = 0;
  const pay = saltPay(s.upgrades, q.salt, s.market.carry);
  s.market.carry = pay.carry;
  earn(s, 'dock', q.amount);
  // An empty bag passes quietly (GDD 37).
  if (q.amount > 0 || q.give > 0) w.events.push({ type: 'sale', amount: q.amount, auto: false, source: 'dock', salt: q.salt, brick: q.brick, gave: q.give, pid: p.id });
  if ((q.amount > 0 || q.give > 0) && !s.market.opened) {
    s.market.opened = true;
    w.events.push({ type: 'firstSale' });
  }
}

/** Periodic sale: every period, the sellable salt in this player's bag, anywhere, at 2 each (GDD 37). */
function periodic(w: World, p: Player, dt: number) {
  const { s } = w;
  const tier = s.market.sale;
  if (!tier || !p.sell.on) return;
  p.sell.left -= dt;
  if (p.sell.left > 1e-9) return;
  p.sell.left += salePeriod(tier);
  if (p.sell.left < 0) p.sell.left = salePeriod(tier);
  const n = sellableSalt(p);
  if (!n) return; // an empty settlement passes quietly
  p.inv.salt -= n;
  const pay = saltPay(s.upgrades, n, s.market.carry);
  s.market.carry = pay.carry;
  earn(s, 'sale', pay.won);
  w.events.push({ type: 'sale', amount: pay.won, auto: true, source: 'sale', salt: n, pid: p.id });
}

/** Dock entry, then the periodic sale, for every player (GDD 37 order). Workers sell in workersTick. */
export function salesTick(w: World, dt: number) {
  for (const p of w.s.players) {
    const inside = inSaleZone(p);
    // A walk that crossed the zone inside one tick still counts as stepping in (GDD 11).
    if ((inside || p.swept) && !p.inDock) dockEntry(w, p);
    p.inDock = inside;
    p.swept = false;
    periodic(w, p, dt);
  }
}

export function buySale(w: World): boolean {
  const { s } = w;
  const m = s.market;
  if (m.sale >= SALE_TIERS.length) return false;
  const cost = SALE_TIERS[m.sale].cost;
  if (s.money < cost) {
    w.events.push({ type: 'error', text: `자금이 ${cost - s.money}원 모자라요.` });
    return false;
  }
  s.money -= cost;
  const before = salePeriod(m.sale);
  m.sale++;
  const after = salePeriod(m.sale);
  // The first sale comes one period after buying; a faster tier keeps the share of the period already done.
  for (const p of s.players) p.sell.left = before ? (p.sell.left / before) * after : after;
  w.events.push({ type: 'saleTier', tier: m.sale });
  return true;
}

// ── workers ──

export function hire(w: World, count: number, at: Player | undefined): boolean {
  const { s } = w;
  const m = s.market;
  const { n, cost } = hireCost(m.workers.length, count);
  if (!n) return false;
  if (s.money < cost) {
    w.events.push({ type: 'error', text: `자금이 ${cost - s.money}원 모자라요.` });
    return false;
  }
  s.money -= cost;
  const home = at && at.at === 'main' ? at : { x: DOCK.x + 1.5, y: DOCK.y + 1.5 };
  for (let i = 0; i < n; i++) {
    // New ones start mixed, which collects first (GDD 37), and stand in a small ring around the player.
    const a = (m.workers.length * 2.4) % (Math.PI * 2);
    m.workers.push({
      id: m.nextWorker++, role: 'mixed', x: home.x + Math.cos(a) * 0.6, y: home.y + Math.sin(a) * 0.4,
      load: 0, wait: 0, task: 'none', goal: -1, path: [], think: 0, soldAt: -99,
    });
  }
  w.events.push({ type: 'hired', count: n, total: m.workers.length });
  return true;
}

export const roleCount = (s: SimState, r: Role) => s.market.workers.filter((wk) => wk.role === r).length;

/**
 * +1 moves one worker into `role` from 대기 (or, for 대기 itself, from whoever has the most);
 * −1 sends one back to 대기 (or, from 대기, to 혼합). Free (GDD 37).
 */
export function shiftRole(w: World, role: Role, delta: 1 | -1): boolean {
  const { s } = w;
  const list = s.market.workers;
  let from: Role;
  let to: Role;
  if (delta > 0) {
    to = role;
    if (role === 'idle') from = (['mixed', 'collect', 'dig'] as Role[]).sort((a, b) => roleCount(s, b) - roleCount(s, a))[0];
    else from = roleCount(s, 'idle') ? 'idle' : (['mixed', 'collect', 'dig'] as Role[]).filter((r) => r !== role).sort((a, b) => roleCount(s, b) - roleCount(s, a))[0];
  } else {
    from = role;
    to = role === 'idle' ? 'mixed' : 'idle';
  }
  const wk = [...list].reverse().find((o) => o.role === from);
  if (!wk || from === to) return false;
  wk.role = to;
  wk.task = 'none';
  wk.goal = -1;
  wk.path = [];
  w.events.push({ type: 'role', role: to, count: roleCount(s, to) });
  return true;
}

/** Tiles no worker digs: the letter 02 marks while that letter is open (GDD 37: quest targets). */
export function protectedTile(s: SimState, x: number, y: number) {
  return !isDone(s, 2) && MARKED.some(([mx, my]) => mx === x && my === y);
}

/** The area cut to 12 × 12 and the map. */
export function clampArea(s: SimState, a: Area): Area {
  const x = Math.max(0, Math.min(s.w - 1, a.x));
  const y = Math.max(0, Math.min(s.h - 1, a.y));
  return { x, y, w: Math.max(1, Math.min(AREA_MAX, a.w, s.w - x)), h: Math.max(1, Math.min(AREA_MAX, a.h, s.h - y)) };
}

/**
 * What an area holds before it is confirmed (board 44): salt the workers can take, protected tiles skipped,
 * and the salt tiles that will let the sea in once dug (connected to water through the area).
 */
export function areaInfo(s: SimState, a: Area) {
  const inA = (x: number, y: number) => x >= a.x && y >= a.y && x < a.x + a.w && y < a.y + a.h;
  let dig = 0;
  let guarded = 0;
  const salt: number[] = [];
  for (let y = a.y; y < a.y + a.h; y++) {
    for (let x = a.x; x < a.x + a.w; x++) {
      const k = y * s.w + x;
      if (s.tile[k] !== T.Salt) continue;
      if (protectedTile(s, x, y)) guarded++;
      else {
        dig++;
        salt.push(k);
      }
    }
  }
  // Water spreads through the area's salt and flat tiles from any water beside them.
  const wet = new Set<number>();
  const stack: number[] = [];
  const water = (t: number) => t === T.Sea || t === T.Canal;
  for (const k of salt) {
    const x = k % s.w;
    const y = (k - x) / s.w;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= s.w || ny >= s.h) continue;
      if (water(s.tile[ny * s.w + nx])) {
        wet.add(k);
        stack.push(k);
        break;
      }
    }
  }
  while (stack.length) {
    const k = stack.pop()!;
    const x = k % s.w;
    const y = (k - x) / s.w;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (!inA(nx, ny)) continue;
      const nk = ny * s.w + nx;
      if (wet.has(nk)) continue;
      const t = s.tile[nk];
      if ((t === T.Salt && !protectedTile(s, nx, ny)) || t === T.Flat) {
        wet.add(nk);
        stack.push(nk);
      }
    }
  }
  return { dig, guarded, wet: [...wet].filter((k) => s.tile[k] === T.Salt) };
}

export function setArea(w: World, a: Area) {
  const { s } = w;
  s.market.area = clampArea(s, a);
  s.market.dry = false;
  for (const wk of s.market.workers) if (wk.task === 'dig') {
    wk.task = 'none';
    wk.goal = -1;
    wk.path = [];
  }
  w.events.push({ type: 'area', tiles: areaInfo(s, s.market.area).dig });
}

/** 자동으로 전환: the area limit is lifted and the diggers look for the nearest salt again (GDD 37). */
export function clearArea(w: World) {
  const { s } = w;
  if (!s.market.area) return false;
  s.market.area = null;
  s.market.dry = false;
  for (const wk of s.market.workers) {
    wk.think = 0;
    if (wk.task === 'dig') {
      wk.task = 'none';
      wk.goal = -1;
      wk.path = [];
    }
  }
  w.events.push({ type: 'areaAuto' });
  return true;
}

export interface WorkerEnv {
  walkable: (x: number, y: number) => boolean;
  /** Break a salt tile the worker finished: map, water and goal counts, no player rewards. */
  breakTile: (k: number) => void;
}

/**
 * Breadth-first walk from a worker's tile until `hit` accepts a tile; returns the path there (start excluded).
 * The search only crosses walkable tiles; `hit` may look at their neighbours.
 */
function bfs(s: SimState, env: WorkerEnv, sx: number, sy: number, hit: (k: number, x: number, y: number) => boolean): number[] | null {
  const W = s.w;
  const start = sy * W + sx;
  const prev = new Int32Array(W * s.h).fill(-2);
  prev[start] = -1;
  const queue = [start];
  for (let qi = 0; qi < queue.length; qi++) {
    const k = queue[qi];
    const x = k % W;
    const y = (k - x) / W;
    if (hit(k, x, y)) {
      const path: number[] = [];
      for (let c = k; c !== start; c = prev[c]) path.push(c);
      return path.reverse();
    }
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= W || ny >= s.h) continue;
      const nk = ny * W + nx;
      if (prev[nk] !== -2 || !env.walkable(nx, ny)) continue;
      prev[nk] = k;
      queue.push(nk);
    }
  }
  return null;
}

const dropAt = (s: SimState, k: number) => s.drops.find((d) => d.y * s.w + d.x === k && d.n > 0);

function sellLoad(w: World, wk: Worker) {
  const { s } = w;
  if (!wk.load) return;
  const pay = saltPay(s.upgrades, wk.load, s.market.carry);
  s.market.carry = pay.carry;
  const amount = pay.won;
  earn(s, 'crew', amount);
  w.events.push({ type: 'sale', amount, auto: true, source: 'crew', salt: wk.load, worker: wk.id });
  wk.load = 0;
  wk.wait = 0;
  wk.soldAt = s.time;
}

/** The player workers follow and collect around: the first one in the harbour. */
const owner = (s: SimState) => s.players.find((p) => p.at === 'main');

function choose(w: World, wk: Worker, env: WorkerEnv) {
  const { s } = w;
  const m = s.market;
  const fx = Math.floor(wk.x);
  const fy = Math.floor(wk.y);
  const lead = owner(s);
  const taken = new Set(m.workers.filter((o) => o !== wk && o.goal >= 0).map((o) => o.goal));
  wk.task = 'none';
  wk.goal = -1;
  wk.path = [];
  // Collect: salt on the ground within 8 tiles of the player, nearest first.
  if ((wk.role === 'collect' || wk.role === 'mixed') && lead) {
    const near = s.drops.filter((d) => d.n > 0 && !taken.has(d.y * s.w + d.x) && Math.hypot(d.x + 0.5 - lead.x, d.y + 0.5 - lead.y) <= COLLECT_RADIUS);
    if (near.length) {
      const keys = new Set(near.map((d) => d.y * s.w + d.x));
      const path = bfs(s, env, fx, fy, (k) => keys.has(k));
      if (path) {
        wk.task = 'collect';
        wk.goal = path.length ? path[path.length - 1] : fy * s.w + fx;
        wk.path = path;
        return;
      }
    }
  }
  // Dig: the nearest free salt tile reachable on foot, from a walkable tile beside it. Without a chosen area the
  // search has no distance limit; with one it stays inside until that is used up (GDD 37 자동 탐색 · 구역 지정).
  if (wk.role === 'dig' || wk.role === 'mixed') {
    const a = m.area;
    let goal = -1;
    const path = bfs(s, env, fx, fy, (_k, x, y) => {
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= s.w || ny >= s.h) continue;
        if (a && (nx < a.x || ny < a.y || nx >= a.x + a.w || ny >= a.y + a.h)) continue;
        const nk = ny * s.w + nx;
        if (s.tile[nk] === T.Salt && !taken.has(nk) && !protectedTile(s, nx, ny)) {
          goal = nk;
          return true;
        }
      }
      return false;
    });
    if (path && goal >= 0) {
      wk.task = 'dig';
      wk.goal = goal;
      wk.path = path;
      return;
    }
    // Only a chosen area runs dry, and it is told once; auto-search just waits for salt or a path (GDD 37).
    if (a && !areaInfo(s, a).dig && !m.dry) {
      m.dry = true;
      w.events.push({ type: 'areaDry' });
    }
  }
  // Otherwise keep near the player, except diggers, who stop (GDD 37).
  if (wk.role !== 'dig' && lead && Math.hypot(lead.x - wk.x, lead.y - wk.y) > 2.2) {
    const px = Math.floor(lead.x);
    const py = Math.floor(lead.y);
    const path = bfs(s, env, fx, fy, (_k, x, y) => Math.abs(x - px) + Math.abs(y - py) <= 1);
    if (path) {
      wk.task = 'follow';
      wk.path = path;
    }
  }
}

/** Is the worker standing beside its dig tile? */
function besideGoal(s: SimState, wk: Worker) {
  const gx = wk.goal % s.w;
  const gy = (wk.goal - gx) / s.w;
  return Math.abs(Math.floor(wk.x) - gx) + Math.abs(Math.floor(wk.y) - gy) === 1;
}

export function workersTick(w: World, dt: number, env: WorkerEnv) {
  const { s } = w;
  for (const wk of s.market.workers) {
    if (wk.role === 'idle') {
      // Stops where it is; what it carries is still sold.
      if (wk.load) sellLoad(w, wk);
      wk.task = 'none';
      wk.goal = -1;
      wk.path = [];
      continue;
    }
    // Targets that went away (the player picked the salt up or finished the tile) are dropped.
    if (wk.task === 'collect' && !dropAt(s, wk.goal)) wk.task = 'none';
    if (wk.task === 'dig' && s.tile[wk.goal] !== T.Salt) wk.task = 'none';
    wk.think -= dt;
    const recheck = wk.think <= 0 && (wk.task === 'follow' || wk.task === 'none' || (wk.role === 'mixed' && wk.task === 'dig'));
    if (recheck) {
      wk.think = 1;
      choose(w, wk, env);
    }
    // Walk the path at 4 tiles a second.
    let step = WORKER_SPEED * dt;
    while (step > 0 && wk.path.length) {
      const k = wk.path[0];
      const tx = (k % s.w) + 0.5;
      const ty = Math.floor(k / s.w) + 0.5;
      const d = Math.hypot(tx - wk.x, ty - wk.y);
      if (d <= step) {
        wk.x = tx;
        wk.y = ty;
        step -= d;
        wk.path.shift();
      } else {
        wk.x += ((tx - wk.x) / d) * step;
        wk.y += ((ty - wk.y) / d) * step;
        step = 0;
      }
    }
    if (!wk.path.length) {
      if (wk.task === 'collect') {
        const d = dropAt(s, wk.goal);
        if (d) {
          const n = Math.min(WORKER_LOAD - wk.load, d.n);
          if (n > 0 && !wk.load) wk.wait = 0;
          d.n -= n;
          wk.load += n;
          s.drops = s.drops.filter((o) => o.n > 0);
        }
        wk.task = 'none';
        wk.goal = -1;
        wk.think = 0;
      } else if (wk.task === 'dig' && besideGoal(s, wk)) {
        const k = wk.goal;
        s.dmg[k] += dt / DIG_TIME;
        if (s.dmg[k] >= s.hard[k] - 1e-9) {
          env.breakTile(k);
          if (!wk.load) wk.wait = 0;
          wk.load += 1; // base yield only: the player's rake does not apply (GDD 37)
          wk.task = 'none';
          wk.goal = -1;
          wk.think = 0;
        }
      } else if (wk.task === 'follow') wk.task = 'none';
    }
    if (wk.load > 0) {
      wk.wait += dt;
      if (wk.load >= WORKER_LOAD || wk.wait >= SELL_WAIT - 1e-9) sellLoad(w, wk);
    }
  }
}

// ── rake mods ──

export const modTier = (s: SimState, line: ModLine) => s.market.mods[line];
/** The tier of the line this player wears, 0 when none. */
export const wornTier = (s: SimState, p: Player, line: ModLine) => (p.mod === line ? s.market.mods[line] : 0);

/** Buy the next tier of a line and put it on (GDD 38: E buys and equips). */
export function buyMod(w: World, p: Player, line: ModLine): boolean {
  const { s } = w;
  const tier = s.market.mods[line];
  if (tier >= MOD_COST.length) return false;
  const cost = MOD_COST[tier];
  if (s.money < cost) {
    w.events.push({ type: 'error', text: `자금이 ${cost - s.money}원 모자라요.` });
    return false;
  }
  s.money -= cost;
  s.market.mods[line] = tier + 1;
  wearMod(p, line);
  w.events.push({ type: 'mod', line, tier: tier + 1, bought: true });
  return true;
}

/** Put on an owned line for free. Changing lines ends 연타's stacks and 물살 (GDD 38). */
export function equipMod(w: World, p: Player, line: ModLine): boolean {
  if (!w.s.market.mods[line] || p.mod === line) return false;
  wearMod(p, line);
  w.events.push({ type: 'mod', line, tier: w.s.market.mods[line], bought: false });
  return true;
}

function wearMod(p: Player, line: ModLine) {
  if (p.mod !== line) {
    p.rake.stacks = 0;
    p.rake.hold = 0;
    p.rake.surge = 0;
  }
  p.mod = line;
}

/** 연타's share of the hit rate: +0.05 a stack, and 물살's ×1.5 (GDD 38). */
export function rushBonus(s: SimState, p: Player | undefined) {
  if (!p || p.mod !== 'rush' || !s.market.mods.rush) return { extra: 0, surge: 1 };
  return { extra: 0.05 * p.rake.stacks, surge: p.rake.surge > 0 ? 1.5 : 1 };
}

/** Time passing for 연타: the hold runs out from the last hit; 물살 ends and resets the stacks. */
export function rakeClock(s: SimState, p: Player, dt: number) {
  const r = p.rake;
  if (p.mod !== 'rush' || !s.market.mods.rush) {
    r.stacks = 0;
    r.hold = 0;
    r.surge = 0;
    return;
  }
  if (r.surge > 0) {
    r.surge -= dt;
    if (r.surge <= 1e-9) {
      r.surge = 0;
      r.stacks = 0;
      r.hold = 0;
    }
    return;
  }
  if (r.stacks > 0) {
    r.hold -= dt;
    if (r.hold <= 1e-9) {
      r.stacks = 0;
      r.hold = 0;
    }
  }
}

/** One valid direct hit with 연타 on: a stack, the hold refreshed, 물살 at ten (GDD 38). Returns true when 물살 starts. */
export function rushHit(s: SimState, p: Player): boolean {
  const tier = wornTier(s, p, 'rush');
  const r = p.rake;
  if (!tier || r.surge > 0) return false;
  const max = tier >= 2 ? 10 : 5;
  r.stacks = Math.min(max, r.stacks + 1);
  r.hold = tier >= 2 ? 4 : 2;
  if (tier >= 3 && r.stacks >= 10) {
    r.surge = 4;
    return true;
  }
  return false;
}

/** Extra salt for a tile this player broke directly with 결정 on, in break order (GDD 38). */
export function prismBonus(s: SimState, p: Player, base: number): number {
  const tier = wornTier(s, p, 'prism');
  if (!tier) return 0;
  const r = p.rake;
  r.count.prism++;
  const n = r.count.prism;
  let extra = 0;
  if (n % 5 === 0) extra += 1;
  if (tier >= 2 && n % 10 === 0) extra += base;
  if (tier >= 3) {
    if (r.star > 0) {
      extra += base;
      r.star--;
    }
    if (n % 20 === 0) r.star = 5; // from the 21st tile on
  }
  return extra;
}

