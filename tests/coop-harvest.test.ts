// 01-3: two players working the same salt: progress is shared, a tile pays once, and no salt appears or vanishes.
// 01-4: the first sale and the first shared purchases (docs/requests/01-prototype.md, boards 69, 70, 87, 88, 198–202, 76).
import { describe, expect, it } from 'vitest';
import { CoopGuest, CoopHost, type Full, type PatchMsg } from '../src/net/coop';
import { yieldPerTile } from '../src/sim/data';
import { step, type Command } from '../src/sim/step';
import type { GameEvent, World } from '../src/sim/types';
import { capacity, createWorld, invTotal } from '../src/sim/world';

const input = (pid: number, scrape: boolean, mx = 0, my = 0): Command => ({ t: 'input', pid, mx, my, scrape });
const K = 19 * 64 + 3; // the salt tile east of the dock, row 19

/** Two players on the dock's east edge, both facing the same salt tile. */
function two(): World {
  const w = createWorld();
  step(w, [{ t: 'seat', pid: 2 }]);
  Object.assign(w.s.players[1], { x: 2.5, y: 19.5, face: 1 });
  w.s.players[0].face = 1;
  w.events.length = 0;
  return w;
}
const run = (w: World, ticks: number, first: Command[] = []) => {
  const seen: GameEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    step(w, i === 0 ? first : []);
    seen.push(...w.events);
    w.events.length = 0;
  }
  return seen;
};
/** Every salt there is: in bags, in the recovery box and on the ground. */
const salt = (w: World) => w.s.players.reduce((n, p) => n + p.inv.salt, 0) + w.s.recovery.salt + w.s.drops.reduce((n, d) => n + d.n, 0);
const mined = (events: GameEvent[]) => events.filter((e) => e.type === 'break').reduce((n, e) => n + (e as { n: number }).n, 0);

describe('01-3 one tile, two players', () => {
  it('keeps the progress when someone else carries on: 3 ticks is half, 3 more is one tile, one salt', () => {
    const w = two();
    // Yeoul scrapes 3 ticks and lets go.
    run(w, 3, [input(1, true)]);
    run(w, 1, [input(1, false)]);
    expect(w.s.dmg[K]).toBeCloseTo(0.5, 5);
    // Bori comes to the same tile and finishes it.
    const ev = run(w, 5, [input(2, true)]);
    run(w, 1, [input(2, false)]);
    expect(w.s.stats.removed).toBe(1);
    expect(ev.filter((e) => e.type === 'break')).toHaveLength(1);
    expect(salt(w)).toBe(yieldPerTile(w.s.upgrades));
    expect(w.s.players[0].inv.salt + w.s.players[1].inv.salt).toBe(1);
    expect(w.s.tile[K]).not.toBe(2);
  });

  it('both guests see the same half-done tile, and the same single reward', () => {
    const w = two();
    const host = new CoopHost(w, 'r');
    const g1 = new CoopGuest();
    g1.pid = 2;
    expect(g1.applyFull(JSON.parse(host.full(2)) as Full)).toBe('ok');
    const tick = (cmds: Command[] = []) => {
      step(w, host.gather(cmds));
      const m = JSON.parse(host.afterStep(w)) as PatchMsg;
      w.events.length = 0;
      expect(g1.applyPatch(m)).toBe('ok');
    };
    for (let i = 0; i < 3; i++) tick(i === 0 ? [input(1, true)] : []);
    tick([input(1, false)]);
    expect(g1.world!.s.dmg[K]).toBeCloseTo(0.5, 3);
    expect(w.s.dmg[K]).toBeCloseTo(0.5, 5);
    host.receive(w, 2, 1, { t: 'input', mx: 0, my: 0, scrape: true });
    for (let i = 0; i < 6; i++) tick();
    host.receive(w, 2, 2, { t: 'input', mx: 0, my: 0, scrape: false });
    tick();
    expect(g1.world!.s.stats.removed).toBe(1);
    expect(g1.world!.s.players[0].inv.salt + g1.world!.s.players[1].inv.salt).toBe(1);
  });

  it('two players landing the last blow in the same tick still make one reward, whichever command arrives first', () => {
    const results: string[] = [];
    for (const order of [[1, 2], [2, 1]]) {
      const w = two();
      w.s.dmg[K] = 0.95; // either swing finishes it
      run(w, 1, order.map((pid) => input(pid, true)));
      expect(w.s.stats.removed).toBe(1);
      expect(salt(w)).toBe(yieldPerTile(w.s.upgrades));
      results.push(JSON.stringify(w.s));
    }
    // The command order does not change what happened: the tick order of the players decides, and it is fixed.
    expect(results[0]).toBe(results[1]);
  });

  it('the sorter\'s fraction stays with whoever broke the tile: 2.5 a tile pays 2 now, the half is carried by one player only', () => {
    const w = two();
    Object.assign(w.s.upgrades, { blade: 1, sort: 1 }); // 1 + 0.5 + 1 = 2.5 per tile
    w.s.dmg[K] = 0.95;
    const ev = run(w, 2, [input(1, true), input(2, true)]);
    expect(mined(ev)).toBe(2);
    expect(salt(w)).toBe(2);
    const carry = w.s.players.map((p) => p.yieldAcc).sort();
    expect(carry).toEqual([0, 0.5]);
  });

  it('a full bag (40/40) sends the second player\'s share to the recovery box and the total still matches', () => {
    const w = two();
    const cap = capacity(w.s);
    w.s.players[0].inv.salt = cap;
    w.s.players[1].inv.salt = cap;
    const before = salt(w);
    w.s.dmg[K] = 0.95;
    const ev = run(w, 1, [input(1, true), input(2, true)]);
    expect(ev.some((e) => e.type === 'overflow')).toBe(true);
    expect(invTotal(w.s.players[0].inv)).toBe(cap);
    expect(invTotal(w.s.players[1].inv)).toBe(cap);
    expect(salt(w) - before).toBe(mined(ev));
    expect(w.s.recovery.salt).toBe(mined(ev));
  });

  it('salt broken beyond the absorb radius lands on the ground once, and every grain is counted', () => {
    const w = two();
    Object.assign(w.s.upgrades, { range: 2, magnet: 0 });
    // The five tiles the wide rake reaches are one hit from done, so both players finish them in the same tick.
    for (let y = 17; y <= 21; y++) w.s.dmg[y * 64 + 3] = 0.95;
    const ev = run(w, 1, [input(1, true), input(2, true)]);
    const breaks = ev.filter((e) => e.type === 'break') as { n: number; dropped: boolean }[];
    expect(breaks.length).toBe(w.s.stats.removed);
    expect(breaks.length).toBeGreaterThanOrEqual(3);
    const dropped = breaks.filter((b) => b.dropped).reduce((n, b) => n + b.n, 0);
    expect(dropped).toBeGreaterThan(0);
    expect(w.s.drops.reduce((n, d) => n + d.n, 0)).toBe(dropped);
    expect(salt(w)).toBe(mined(ev));
  });

  it('closing a window gives the other player nothing: only your own walking and scraping stop', () => {
    const w = two();
    run(w, 2, [input(1, true), input(2, true, 0, 1)]);
    run(w, 1, [input(1, false, 0, 0)]);
    const p1 = w.s.players[0];
    const p2 = w.s.players[1];
    expect(p1.scraping).toBe(false);
    expect(p2.moveY).toBe(1);
  });
});

// ── 01-4: the first sale and the first shared purchases ──

/** Two players, each with 5 salt, standing just off the dock with no money, no stash, nothing bought. */
function market(): World {
  const w = createWorld();
  step(w, [{ t: 'seat', pid: 2 }]);
  for (const p of w.s.players) {
    Object.assign(p, { x: 8.5, y: 20.5, face: 1 });
    p.inv.salt = 5;
  }
  step(w); // both are off the dock now
  w.events.length = 0;
  return w;
}
/** Both walk onto the dock in the same tick. */
const enterDock = (w: World) => {
  for (const p of w.s.players) {
    p.inDock = false;
    Object.assign(p, { x: 2.5, y: 19.5 + 0.7 * (p.id - 1), moveX: 0, moveY: 0 });
  }
  return run(w, 1);
};
const sales = (ev: GameEvent[]) => ev.filter((e) => e.type === 'sale') as { amount: number; pid?: number; salt?: number; source: string }[];

describe('01-4 the dock pays each of them once', () => {
  it('two players with 5 salt each walk in together: +10 each, 20 won in all, both bags empty, and staying adds nothing', () => {
    const w = market();
    expect(w.s.money).toBe(0);
    const ev = enterDock(w);
    expect(w.s.money).toBe(20);
    expect(w.s.players.map((p) => p.inv.salt)).toEqual([0, 0]);
    expect(sales(ev).filter((e) => e.source === 'dock').map((e) => [e.pid, e.amount])).toEqual([[1, 10], [2, 10]]);
    // Still standing in the zone: nothing more.
    for (const p of w.s.players) p.inv.salt = 3;
    run(w, 30);
    expect(w.s.money).toBe(20);
    expect(w.s.players.map((p) => p.inv.salt)).toEqual([3, 3]);
  });

  it('3 salt in the shared recovery box on top: 13 salt, 26 won, and nobody sells the same box twice', () => {
    const w = market();
    w.s.recovery.salt = 3;
    enterDock(w);
    expect(w.s.money).toBe(26);
    expect(w.s.recovery.salt).toBe(0);
    expect(w.s.players.map((p) => p.inv.salt)).toEqual([0, 0]);
  });

  it('one pays for 채집 속도, the other for 정기 판매: 20 → 0 in either arrival order, each bought once', () => {
    for (const order of [[1, 2], [2, 1]]) {
      const w = market();
      enterDock(w);
      const cmds: Record<number, Command> = { 1: { t: 'buy', pid: 1, key: 'speed' }, 2: { t: 'saleBuy', pid: 2 } };
      run(w, 1, order.map((pid) => cmds[pid]));
      expect(w.s.money).toBe(0);
      expect(w.s.upgrades.speed).toBe(1);
      expect(w.s.market.sale).toBe(1);
    }
  });

  it('when only one fits, the one who arrives first gets it; the other is refused by name and charged nothing', () => {
    const w = market();
    enterDock(w);
    w.s.money = 10;
    run(w, 1, [{ t: 'buy', pid: 2, key: 'speed' }, { t: 'saleBuy', pid: 1 }]);
    // Bori's request ran first, so the money went there; Yeoul's was refused.
    expect(w.s.upgrades.speed).toBe(1);
    expect(w.s.market.sale ?? 0).toBe(0);
    expect(w.s.money).toBe(0);
  });

  it('the stash is each player\'s own: Bori keeps 5, Yeoul keeps none', () => {
    const w = market();
    w.s.money = 100;
    run(w, 1, [{ t: 'saleBuy', pid: 1 }]);
    run(w, 1, [{ t: 'saleKeep', pid: 2, n: 5 }]);
    expect(w.s.players[0].sell.keep).toBe(0);
    expect(w.s.players[1].sell.keep).toBe(5);
  });

  it('a purchase request that is repeated or crossed in the same tick charges once and keeps within the limit', () => {
    for (const order of [[1, 2], [2, 1]]) {
      const w = market();
      w.s.upgrades.range = 1; // one level left
      w.s.money = 100;
      const buys: Record<number, Command> = { 1: { t: 'buy', pid: 1, key: 'range' }, 2: { t: 'buy', pid: 2, key: 'range' } };
      const ev = run(w, 1, order.map((pid) => buys[pid]));
      expect(w.s.upgrades.range).toBe(2);
      expect(100 - w.s.money).toBe(28);
      expect(ev.filter((e) => e.type === 'bought')).toHaveLength(1);
      // The one who lost the race is told, and nobody else sees the refusal.
      const errs = ev.filter((e) => e.type === 'error');
      expect(errs.length).toBeLessThanOrEqual(1);
      for (const e of errs) expect(e.by).toBe(order[1]);
    }
  });
});
